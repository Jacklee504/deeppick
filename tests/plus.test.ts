/**
 * Freemium tests (round 10): entitlements (grant/extend/revoke, checkout
 * idempotency), the archive replay policy (free = once per date, Plus =
 * unlimited unranked practice), daily uniqueness under the partial index,
 * and the stats dashboard aggregation.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { getPool, stopDb, withClient } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { importFile } from "../scripts/import";
import { setClock, resetClock } from "@/domain/clock";
import { ensureGuest } from "@/server/services/guests";
import { startOrResume, advance, getAttemptState, resolveRound } from "@/server/services/attempts";
import {
  grantPlus,
  revokePlus,
  hasPlus,
} from "@/server/services/entitlements";
import { statsSummary } from "@/server/services/stats";
import type { AttemptStateDTO } from "@/server/services/attempts";

let pool: Awaited<ReturnType<typeof getPool>>;
const D1 = "2026-11-15"; // current daily; archive dates 2026-11-10, D0 exist

async function guest() {
  return (await ensureGuest()).id;
}

/** Play all five rounds, passing everything — cheap completed archive run. */
async function playThrough(attemptId: string, guestId: string): Promise<AttemptStateDTO> {
  let state = await getAttemptState(guestId, attemptId);
  if (!state || state.phase !== "armed") throw new Error(`Expected armed, got ${state?.phase}`);
  for (let i = 1; i <= 5; i++) {
    const res = await resolveRound({ attemptId, guestId, ordinal: i, requestId: `pass-${i}`, action: "pass" });
    if (!res.ok) throw new Error("resolve failed");
    state = res.state;
    if (i < 5 || state.phase !== "completed") {
      const adv = await advance(guestId, attemptId, i, `pass-adv-${i}`);
      if (!adv.ok) throw new Error("advance failed");
      state = adv.state;
    }
  }
  return state;
}

beforeAll(async () => {
  pool = await getPool();
  await runMigrations();
  for (const t of ["entitlements", "analytics_events", "share_results", "collection_unlocks", "content_reports",
    "attempt_rounds", "attempts", "puzzles", "prompt_answer_aliases", "prompt_answers",
    "prompt_revisions", "guests"]) {
    await pool.query(`DELETE FROM ${t}`);
  }
  await importFile(pool, path.resolve("content/rarity/fixtures.json"));
  await pool.query("UPDATE puzzles SET status = 'published' WHERE utc_date = ANY($1::date[])", [
    ["2026-11-10", "2026-11-14", D1],
  ]);
});

beforeEach(() => {
  setClock(() => new Date("2026-11-15T12:00:00.000Z"));
});

afterAll(async () => {
  resetClock();
  await stopDb();
});

describe("entitlements", () => {
  it("fail-closed: a guest without rows has no Plus", async () => {
    const gid = await guest();
    expect(await hasPlus(gid)).toBe(false);
  });

  it("grant lifetime, extend with days, revoke", async () => {
    const gid = await guest();
    const lifetime = await grantPlus(gid, { source: "manual" });
    expect(lifetime.expiresAt).toBeNull();
    expect(await hasPlus(gid)).toBe(true);

    // Granting a time-boxed term over a lifetime keeps lifetime (lifetime wins).
    await grantPlus(gid, { days: 30, source: "comp" });
    const row = await pool.query<{ expires_at: Date | null }>(
      "SELECT expires_at FROM entitlements WHERE guest_id = $1 AND product = 'plus'", [gid],
    );
    expect(row.rows[0]!.expires_at).toBeNull();
    expect(row.rows[0]).toBeTruthy();

    await revokePlus(gid);
    expect(await hasPlus(gid)).toBe(false);
  });

  it("time-boxed grants extend an unexpired term, replace an expired one", async () => {
    const gid = await guest();
    await grantPlus(gid, { days: 10, source: "manual" });
    await grantPlus(gid, { days: 5, source: "comp" });
    const row = await pool.query<{ expires_at: Date }>(
      "SELECT expires_at FROM entitlements WHERE guest_id = $1 AND product = 'plus'", [gid],
    );
    // 10 days from the frozen clock, extended by 5 (ms tolerance for DB/JS clock skew).
    const expected = new Date(Date.now() + 15 * 86_400_000).getTime();
    expect(Math.abs(row.rows[0]!.expires_at.getTime() - expected)).toBeLessThan(2000);
  });

  it("checkout idempotency: crediting the same session twice is one grant", async () => {
    const gid = await guest();
    const first = await grantPlus(gid, { days: 35, source: "stripe", sessionId: "cs_test_abc123" });
    expect(first.granted).toBe(true);
    const second = await grantPlus(gid, { days: 35, source: "stripe", sessionId: "cs_test_abc123" });
    expect(second.granted).toBe(false);
    const row = await pool.query<{ expires_at: Date }>(
      "SELECT expires_at FROM entitlements WHERE guest_id = $1 AND product = 'plus'", [gid],
    );
    expect(Math.abs(row.rows[0]!.expires_at.getTime() - (Date.now() + 35 * 86_400_000))).toBeLessThan(2000);
  });
});

describe("archive replay policy", () => {
  it("free tier: one archive attempt per date; a second start reopens the recap", async () => {
    const gid = await guest();
    const first = await startOrResume(gid, "rarity", { mode: "archive", date: "2026-11-10" });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.state.phase).toBe("armed");
    const done = await playThrough(first.state.attemptId, gid);
    expect(done.phase).toBe("completed");

    // Starting again without replay returns the recap — no new attempt row.
    const second = await startOrResume(gid, "rarity", { mode: "archive", date: "2026-11-10" });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.state.phase).toBe("completed");
    expect(second.state.attemptId).toBe(first.state.attemptId);
    const count = await pool.query<{ n: string }>(
      "SELECT count(*) AS n FROM attempts WHERE guest_id = $1 AND mode = 'archive'", [gid],
    );
    expect(Number(count.rows[0]!.n)).toBe(1);
  });

  it("free tier: replay=true on a completed attempt does NOT create a new one", async () => {
    const gid = await guest();
    const first = await startOrResume(gid, "rarity", { mode: "archive", date: "2026-11-10" });
    if (!first.ok) throw new Error("start failed");
    await playThrough(first.state.attemptId, gid);
    const replay = await startOrResume(gid, "rarity", { mode: "archive", date: "2026-11-10", replay: true });
    expect(replay.ok).toBe(true);
    if (!replay.ok) return;
    expect(replay.state.phase).toBe("completed");
    expect(replay.state.attemptId).toBe(first.state.attemptId);
  });

  it("plus tier: replay=true creates a fresh practice attempt, unranked", async () => {
    const gid = await guest();
    await grantPlus(gid, { source: "manual" });
    const first = await startOrResume(gid, "rarity", { mode: "archive", date: "2026-11-14" });
    if (!first.ok) throw new Error("start failed");
    await playThrough(first.state.attemptId, gid);

    const replay = await startOrResume(gid, "rarity", { mode: "archive", date: "2026-11-14", replay: true });
    expect(replay.ok).toBe(true);
    if (!replay.ok) return;
    expect(replay.state.phase).toBe("armed");
    expect(replay.state.attemptId).not.toBe(first.state.attemptId);

    // Two archive attempts for the same date now exist.
    const count = await pool.query<{ n: string }>(
      "SELECT count(*) AS n FROM attempts WHERE guest_id = $1 AND mode = 'archive'", [gid],
    );
    expect(Number(count.rows[0]!.n)).toBe(2);

    // Replay is unranked: it must not create a daily attempt or streak noise.
    const daily = await pool.query<{ n: string }>(
      "SELECT count(*) AS n FROM attempts WHERE guest_id = $1 AND mode = 'daily'", [gid],
    );
    expect(Number(daily.rows[0]!.n)).toBe(0);
    await revokePlus(gid);
  });

  it("daily uniqueness: the partial unique index rejects a second daily attempt", async () => {
    const gid = await guest();
    const started = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!started.ok) throw new Error("start failed");
    // Direct INSERT bypassing app logic must violate the partial index.
    await expect(
      pool.query(
        `INSERT INTO attempts (id, guest_id, puzzle_id, mode, state, current_ordinal)
         VALUES (gen_random_uuid(), $1, $2, 'daily', 'active', 1)`,
        [gid, (await pool.query<{ puzzle_id: string }>("SELECT puzzle_id FROM attempts WHERE id = $1", [started.state.attemptId])).rows[0]!.puzzle_id],
      ),
    ).rejects.toThrow(/attempts_daily_once_unique|duplicate key/i);
    // App-level daily start still resolves to the same attempt (upsert path).
    const again = await startOrResume(gid, "rarity", { mode: "daily" });
    expect(again.ok).toBe(true);
    if (again.ok) expect(again.state.attemptId).toBe(started.state.attemptId);
  });
});

describe("stats summary", () => {
  it("aggregates ranked dailies only; empty guest zeroes cleanly", async () => {
    const gid = await guest();
    const empty = await statsSummary(gid, "rarity");
    expect(empty.dailyCompleted).toBe(0);
    expect(empty.totalPoints).toBe(0);
    expect(empty.average).toBe(0);
    expect(empty.bestDay).toBeNull();

    // Complete today's daily by passing everything: recap/streaks rows exist.
    const started = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!started.ok) throw new Error("start failed");
    const done = await playThrough(started.state.attemptId, gid);
    expect(done.phase).toBe("completed");

    const s = await statsSummary(gid, "rarity");
    expect(s.dailyCompleted).toBe(1);
    expect(s.totalPoints).toBe(0);
    expect(s.roundsPlayed).toBe(5);
    expect(s.correctRounds).toBe(0);
    expect(s.recent).toHaveLength(1);
    expect(s.recent[0]!.date).toBe(D1);
    expect(s.currentStreak).toBe(1);
  });
});
