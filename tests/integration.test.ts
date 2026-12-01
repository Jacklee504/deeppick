/**
 * Integration tests: the guest loop against a real database with a test-only
 * injectable clock. Covers duplicated submissions, refresh after submit,
 * advancing twice, wrong guest, answer-key exposure, stale revisions,
 * UTC rollover, same-date replay, archive, sharing and the collection.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getPool, stopDb } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { importFile, storePuzzles, type ContentFile } from "../scripts/import";
import { publishStagedPuzzles, renewDailyDigs } from "../scripts/release";
import { addDays, setClock, resetClock } from "@/domain/clock";
import { ensureGuest } from "@/server/services/guests";import {
  startOrResume,
  resolveRound,
  advance,
  getAttemptState,
  getRecapForAttempt,
  computeStreaks,
} from "@/server/services/attempts";
import { getShare, createShare, revokeShare } from "@/server/services/share";
import { listCollection } from "@/server/services/collection";
import { getPublishedPuzzle, listArchiveIndex } from "@/server/services/puzzles";
import { weeklyDigJournal } from "@/server/services/stats";
import * as audience from "@/server/services/aggregate";
import { createReport, listReports, reportQuality, setReportStatus } from "@/server/services/reports";
import { withClient } from "@/server/db/client";
import { signPayload } from "@/server/crypto";
import type { AttemptStateDTO } from "@/server/services/attempts";

let pool: Awaited<ReturnType<typeof getPool>>;
const D0 = "2026-11-14"; // older daily
const D1 = "2026-11-15"; // current daily

async function guest() {
  return (await ensureGuest()).id;
}

/** Play rounds from `from` (1-based) to 5, choosing answers per round. */
async function playRounds(
  attemptId: string,
  guestId: string,
  choices: (string | null)[], // null = pass; "" = nothing this round
  startOrdinal: number,
): Promise<AttemptStateDTO> {
  let state = await getAttemptState(guestId, attemptId);
  if (!state || state.phase !== "armed") throw new Error(`Expected armed state, got ${state?.phase}`);
  for (let i = startOrdinal; i <= 5; i++) {
    if (state.phase !== "armed") throw new Error("unexpected phase " + state.phase);
    const choice = choices[i - 1];
    if (choice !== "") {
      const res =
        choice === null
          ? await resolveRound({ attemptId, guestId, ordinal: i, requestId: `req-pass-${i}`, action: "pass" })
          : await resolveRound({ attemptId, guestId, ordinal: i, requestId: `req-sub-${i}`, action: "submit", value: choice });
      if (!res.ok) throw new Error("resolve failed: " + JSON.stringify(res));
      state = res.state;
    }
    if (i < 5) {
      const adv = await advance(guestId, attemptId, i, `req-adv-${i}`);
      if (!adv.ok) throw new Error("advance failed: " + JSON.stringify(adv));
      state = adv.state;
    } else {
      const adv = await advance(guestId, attemptId, 5, "req-adv-5");
      if (!adv.ok) throw new Error("final advance failed: " + JSON.stringify(adv));
      state = adv.state;
    }
  }
  return state;
}

async function revisionChoices(attemptId: string): Promise<{ revision_id: string }[]> {
  const r = await pool.query("SELECT revision_id FROM attempt_rounds WHERE attempt_id = $1 ORDER BY ordinal", [attemptId]);
  return r.rows;
}
void revisionChoices;

beforeAll(async () => {
  pool = await getPool();
  await runMigrations();
  // Fresh test data.
  for (const t of ["analytics_events", "share_results", "collection_unlocks", "content_reports",
    "attempt_rounds", "attempts", "puzzles", "prompt_answer_aliases", "prompt_answers",
    "prompt_revisions", "guests"]) {
    await pool.query(`DELETE FROM ${t}`);
  }
  await importFile(pool, path.resolve("content/rarity/fixtures.json"));
  // Publish test dates, simulating the release step.
  await pool.query("UPDATE puzzles SET status = 'published' WHERE utc_date = ANY($1::date[])", [
    ["2026-11-10", D0, D1],
  ]);
});

beforeEach(() => {
  setClock(() => new Date("2026-11-15T12:00:00.000Z"));
});

afterAll(async () => {
  resetClock();
  await stopDb();
});

describe("daily guest loop and scoring fixtures", () => {
  it("scores a full run: five top finds = 500; passes/misses = 0; and idempotent retries", async () => {
    const gid = await guest();
    const started = await startOrResume(gid, "rarity", { mode: "daily" });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.puzzle.date).toBe(D1);
    expect(started.state.phase).toBe("armed");

    const revs = await revisionChoices(started.state.attemptId);
    // Fixture banks: epsilon round top find is "Juliett"; gamma "Omegal"; delta "Popokotea"; beta "Gamma"; alpha "Omega".
    const state = await playRounds(started.state.attemptId, gid, ["Omega", "Gamma", "Omegal", "Popokotea", "Juliett"], 1);
    expect(state.phase).toBe("completed");
    if (state.phase !== "completed") return;
    expect(state.recap.total).toBe(500);
    for (const round of state.recap.rounds) {
      expect(round.aggregate?.playerAnswerCount).toBeGreaterThanOrEqual(1);
      // Counts are useful from the first player; percentages stay hidden
      // until the public population threshold is reached.
      expect(round.aggregate?.playerAnswerPercent).toBeUndefined();
    }

    // Exact retry returns the original outcome without changing the score.
    const again = await resolveRound({
      attemptId: started.state.attemptId,
      guestId: gid,
      ordinal: 3,
      requestId: "req-sub-3",
      action: "submit",
      value: "Omegal",
    });
    expect(again.ok).toBe(true);
    if (again.ok && again.state.phase === "completed") expect(again.state.recap.total).toBe(500);

    // A conflicting request for an already-resolved round returns saved state.
    await resolveRound({
      attemptId: started.state.attemptId,
      guestId: gid,
      ordinal: 3,
      requestId: "other-request",
      action: "submit",
      value: "Gammal",
    });
    const conflict = await resolveRound({
      attemptId: started.state.attemptId,
      guestId: gid,
      ordinal: 3,
      requestId: "other-request-2",
      action: "submit",
      value: "Gammal",
    });
    expect(conflict.ok).toBe(true);
    if (conflict.ok && conflict.state.phase === "resolved") {
      expect(conflict.state.reveal.acceptedAnswer?.canonical).toBe("Omegal"); // unchanged
    }
  });

  it("gives zero for a miss and enforces one scored attempt per guest, game and date", async () => {
    const gid = await guest();
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    await playRounds(a.state.attemptId, gid, [null, null, null, null, null], 1);
    const recap = await getRecapForAttempt(gid, a.state.attemptId);
    expect(recap?.total).toBe(0);
    // Repeated start returns the same (now completed) attempt, not a new one.
    const b = await startOrResume(gid, "rarity", { mode: "daily" });
    expect(b.ok).toBe(true);
    if (b.ok) expect(b.state.phase).toBe("completed");
  });

  it("builds a weekly journal from immutable ranked scores and each day’s deepest find", async () => {
    const gid = await guest();
    const started = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!started.ok || started.state.phase !== "armed") throw new Error("start failed");
    await playRounds(started.state.attemptId, gid, ["Omega", "Gamma", "Omegal", "Popokotea", "Juliett"], 1);

    const journal = await weeklyDigJournal(gid, "rarity");
    expect(journal).toHaveLength(1);
    expect(journal[0]).toMatchObject({ date: D1, score: 500 });
    expect(journal[0]?.rarest?.tierLabel).toBe("Top find");
  });

  it("saves the answer and opens the recap when audience SQL fails", async () => {
    const gid = await guest();
    const started = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!started.ok || started.state.phase !== "armed") throw new Error("start failed");
    const attemptId = started.state.attemptId;

    const count = vi.spyOn(audience, "countOtherFindsForRound").mockImplementationOnce(async (client) => {
      await client.query("SELECT 1 / 0");
      throw new Error("Expected PostgreSQL to reject the query");
    });
    const aggregates = vi.spyOn(audience, "computeRoundAggregates").mockImplementationOnce(async (client) => {
      await client.query("SELECT 1 / 0");
      throw new Error("Expected PostgreSQL to reject the query");
    });
    try {
      const result = await resolveRound({
        attemptId, guestId: gid, ordinal: 1, action: "submit", value: "Omega", requestId: "save-without-count",
      });
      expect(result).toMatchObject({
        ok: true, state: { phase: "resolved", score: 100, reveal: { outcome: "correct" } },
      });
      expect(await getAttemptState(gid, attemptId)).toMatchObject({
        phase: "resolved", score: 100, reveal: { acceptedAnswer: { canonical: "Omega" } },
      });
      expect(await advance(gid, attemptId, 1, "advance-without-count")).toMatchObject({ ok: true });
      const done = await playRounds(attemptId, gid, [null, null, null, null, null], 2);
      expect(done).toMatchObject({ phase: "completed", recap: { total: 100 } });
      if (done.phase !== "completed") throw new Error("recap did not open");
      expect(done.recap.rounds[0]?.aggregate).toBeUndefined();
      expect(aggregates).toHaveBeenCalledOnce();
    } finally {
      count.mockRestore();
      aggregates.mockRestore();
    }
  });

  it("keeps confirmed rejections and wrong matches separate in editorial review", async () => {
    const gid = await guest();
    const started = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!started.ok || started.state.phase !== "armed") throw new Error("start failed");
    const round = (await revisionChoices(started.state.attemptId))[0]!;
    const common = { revisionId: round.revision_id, reason: "Check the intended entity against the scope." };
    expect(await createReport({ ...common, kind: "missing_answer", proposedAnswer: "Regional name",
      supportingUrl: "https://example.org/catalogue" })).toEqual({ ok: true });
    expect(await createReport({ ...common, kind: "wrong_match", proposedAnswer: "Shared name",
      matchedAnswer: "Reported entity" })).toEqual({ ok: true });
    const reports = await listReports();
    const rejection = reports.find((report) => report.proposedAnswer === "Regional name")!;
    const match = reports.find((report) => report.proposedAnswer === "Shared name")!;
    expect(rejection).toMatchObject({
      revisionId: round.revision_id, prompt: started.state.prompt.text, scope: started.state.prompt.scope,
      supportingUrl: "https://example.org/catalogue",
    });
    expect(match.matchedAnswer).toBe("Reported entity");
    expect(await setReportStatus(rejection.id, "accepted")).toBe(true);
    expect(await setReportStatus(match.id, "rejected")).toBe(true);
    expect(await reportQuality()).toEqual([
      { kind: "missing_answer", reviewed: 1, confirmed: 1 },
      { kind: "wrong_match", reviewed: 1, confirmed: 0 },
    ]);
  });

  it("counts other completed digs that found the same answer in the round reveal", async () => {
    const other = await guest();
    const earlier = await startOrResume(other, "rarity", { mode: "daily" });
    if (!earlier.ok || earlier.state.phase !== "armed") throw new Error("start failed");
    await playRounds(earlier.state.attemptId, other, ["Omega", null, null, null, null], 1);
    const gid = await guest();
    const started = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!started.ok || started.state.phase !== "armed") throw new Error("start failed");
    const result = await resolveRound({
      guestId: gid, attemptId: started.state.attemptId, ordinal: 1,
      action: "submit", value: "Omega", requestId: "audience-count",
    });
    expect(result.ok && result.state).toMatchObject({
      phase: "resolved", reveal: { outcome: "correct", otherFinds: expect.any(Number) },
    });
    if (result.ok && result.state.phase === "resolved") {
      expect(result.state.reveal.otherFinds).toBeGreaterThan(0);
    }
  });

  it("scopes audience counts to today’s puzzle round even when a revision is reused on another date", async () => {
    // The fixtures deliberately reuse prompt revisions on D0 and D1. A
    // revision-only population would count yesterday's Alga find in today's
    // round reveal and recap.
    const yesterdayGuest = await guest();
    setClock(() => new Date(`${D0}T12:00:00.000Z`));
    const yesterday = await startOrResume(yesterdayGuest, "rarity", { mode: "daily" });
    if (!yesterday.ok || yesterday.state.phase !== "armed") throw new Error("start failed");
    const yesterdayDone = await playRounds(yesterday.state.attemptId, yesterdayGuest, ["Alga", null, null, null, null], 1);
    expect(yesterdayDone.phase).toBe("completed");

    const todayGuest = await guest();
    setClock(() => new Date(`${D1}T12:00:00.000Z`));
    const today = await startOrResume(todayGuest, "rarity", { mode: "daily" });
    if (!today.ok || today.state.phase !== "armed") throw new Error("start failed");
    const id = today.state.attemptId;
    const reveal = await resolveRound({
      attemptId: id, guestId: todayGuest, ordinal: 1,
      action: "submit", value: "Alga", requestId: "scope-reveal",
    });
    expect(reveal.ok).toBe(true);
    if (reveal.ok && reveal.state.phase === "resolved") {
      expect(reveal.state.reveal.otherFinds).toBe(0);
    }
    const adv = await advance(todayGuest, id, 1, "scope-adv");
    expect(adv.ok).toBe(true);
    const done = await playRounds(id, todayGuest, [null, null, null, null, null], 2);
    expect(done.phase).toBe("completed");
    if (done.phase === "completed") {
      expect(done.recap.rounds[0]?.aggregate?.playerAnswerCount).toBe(1);
    }
  });

  it("counts aliases under their accepted canonical answer", async () => {
    const gid = await guest();
    const started = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!started.ok || started.state.phase !== "armed") throw new Error("start failed");
    const id = started.state.attemptId;
    // "omeega" is a fixture alias for the accepted canonical answer Omega.
    const alias = await resolveRound({
      attemptId: id, guestId: gid, ordinal: 1,
      action: "submit", value: "omeega", requestId: "alias-count",
    });
    expect(alias.ok).toBe(true);
    if (alias.ok && alias.state.phase === "resolved") {
      expect(alias.state.reveal.acceptedAnswer?.canonical).toBe("Omega");
    }
    const adv = await advance(gid, id, 1, "alias-adv");
    expect(adv.ok).toBe(true);
    const done = await playRounds(id, gid, [null, null, null, null, null], 2);
    expect(done.phase).toBe("completed");
    if (done.phase === "completed") {
      const round = done.recap.rounds[0]!;
      expect(round.acceptedCanonical).toBe("Omega");
      expect(round.aggregate?.playerAnswerCount).toBeGreaterThanOrEqual(1);
    }
  });

  it("journals only this guest’s completed ranked digs in the last seven UTC dates", async () => {
    const gid = await guest();
    setClock(() => new Date(`${D0}T12:00:00.000Z`));
    const daily = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!daily.ok || daily.state.phase !== "armed") throw new Error("start failed");
    await playRounds(daily.state.attemptId, gid, [null, null, null, null, null], 1);
    // Today is included, even with an all-pass run (no deepest find).
    const todayJournal = await weeklyDigJournal(gid, "rarity");
    expect(todayJournal).toHaveLength(1);
    expect(todayJournal[0]).toMatchObject({ date: D0, score: 0, rarest: undefined });

    setClock(() => new Date(`${D1}T12:00:00.000Z`));
    // A completed archive run on the same date stays out of the journal.
    const archiveGuest = await guest();
    const archive = await startOrResume(archiveGuest, "rarity", { date: D0, mode: "archive" });
    if (!archive.ok || archive.state.phase !== "armed") throw new Error("archive start failed");
    await playRounds(archive.state.attemptId, archiveGuest, ["Alfa", "Bravo", "Gammal", "Kākāpō", "Echo"], 1);
    expect(await weeklyDigJournal(archiveGuest, "rarity")).toHaveLength(0);

    // A second guest never sees the first guest's journal.
    const other = await guest();
    expect(await weeklyDigJournal(other, "rarity")).toHaveLength(0);

    // D0 + 6 is still inside the seven-day window; D0 + 7 is the cutoff.
    setClock(() => new Date(`${addDays(D0, 6)}T12:00:00.000Z`));
    expect(await weeklyDigJournal(gid, "rarity")).toHaveLength(1);
    setClock(() => new Date(`${addDays(D0, 7)}T12:00:00.000Z`));
    expect(await weeklyDigJournal(gid, "rarity")).toHaveLength(0);
  });

  it("rejects wrong-guest mutations and blank input without finishing a round", async () => {
    const gid = await guest();
    const other = await guest();
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const wrong = await resolveRound({
      attemptId: a.state.attemptId,
      guestId: other,
      ordinal: 1,
      requestId: "x",
      action: "submit",
      value: "Omega",
    });
    expect(wrong.ok).toBe(false);
    if (!wrong.ok && "status" in wrong) expect(wrong.status).toBe(404);
    const blank = await resolveRound({
      attemptId: a.state.attemptId,
      guestId: gid,
      ordinal: 1,
      requestId: "y",
      action: "submit",
      value: "   ",
    });
    expect(blank.ok).toBe(false);
    if (!blank.ok && "recoverable" in blank) expect(blank.recoverable).toBe(true);
    // Round still armed and clock not consumed.
    const st = await getAttemptState(gid, a.state.attemptId);
    expect(st?.phase).toBe("armed");
  });

  it("runs the typo-confirm flow: suggest, confirm scores, outdated candidate cannot score", async () => {
    const gid = await guest();
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const id = a.state.attemptId;
    // Reach round 3: rounds 1 and 2.
    for (const [i, v] of [[1, "Omega"], [2, "Gamma"]] as const) {
      const r = await resolveRound({ attemptId: id, guestId: gid, ordinal: i, requestId: `pre-${i}`, action: "submit", value: v });
      expect(r.ok).toBe(true);
      const adv = await advance(gid, id, i, `preadv-${i}`);
      expect(adv.ok).toBe(true);
    }
    // "Omegla" is one edit from "Omegal" (transposition) → suggestion.
    const sugg = await resolveRound({ attemptId: id, guestId: gid, ordinal: 3, requestId: "s1", action: "submit", value: "Omegla" });
    expect(sugg.ok).toBe(false);
    if (!sugg.ok && "code" in sugg) expect(sugg.code).toBe("suggestion");
    const suggestion = sugg.ok ? undefined : (sugg as { state?: { suggestion?: { token: string; label: string } } }).state?.suggestion;
    expect(suggestion).toBeDefined();
    expect(suggestion!.label).toBe("Omegal");

    // Confirming a stale (expired) candidate token cannot score.
    const stale = signPayload({ aid: id, ord: 3, entityId: "entity", exp: Date.now() - 1000 });
    const staleRes = await resolveRound({ attemptId: id, guestId: gid, ordinal: 3, requestId: "s2", action: "confirm", value: "Omegla", candidateToken: stale });
    expect(staleRes.ok).toBe(false); // treated as unrecognised entry, round continues

    // Confirming the valid candidate commits the tier.
    const ok = await resolveRound({ attemptId: id, guestId: gid, ordinal: 3, requestId: "s3", action: "confirm", value: "Omegla", candidateToken: suggestion!.token });
    expect(ok.ok).toBe(true);
    void ok;
  });

  it("unrecognised entries: three inline rejections, then the next nonempty entry is final without an early answer spoiler", async () => {
    const gid = await guest();
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const id = a.state.attemptId;
    for (let i = 1; i <= 3; i++) {
      const r = await resolveRound({ attemptId: id, guestId: gid, ordinal: 1, requestId: `u${i}`, action: "submit", value: `zz${i}q` });
      expect(r.ok).toBe(false);
      if (!r.ok && "code" in r) expect(r.code).toBe("unrecognised");
    }
    // Fourth nonempty well-formed entry is final: rejected → round resolves Unrecognised for zero.
    const final = await resolveRound({ attemptId: id, guestId: gid, ordinal: 1, requestId: "u4", action: "submit", value: "zz4q" });
    expect(final.ok).toBe(true);
    if (final.ok && final.state.phase === "resolved") {
      expect(final.state.reveal.outcome).toBe("unrecognised");
      expect(final.state.reveal.points).toBe(0);
      expect(final.state.reveal).not.toHaveProperty("exampleOnMiss");
    }
  });

  it("strips a legacy stored miss example on resume and duplicate retry", async () => {
    const gid = await guest();
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const id = a.state.attemptId;
    const passed = await resolveRound({
      attemptId: id, guestId: gid, ordinal: 1, action: "pass", requestId: "legacy-pass",
    });
    expect(passed.ok).toBe(true);
    // Older payloads stored the editor's example on the round reveal. Simulate
    // one so the resume and retry paths are exercised against real stored JSON.
    await pool.query(
      `UPDATE attempt_rounds
       SET outcome_payload = outcome_payload || '{"exampleOnMiss":"Alfa"}'::jsonb
       WHERE attempt_id = $1 AND ordinal = 1`,
      [id],
    );

    const resumed = await getAttemptState(gid, id);
    expect(resumed?.phase).toBe("resolved");
    if (resumed?.phase === "resolved") {
      expect(resumed.reveal).not.toHaveProperty("exampleOnMiss");
      expect(JSON.stringify(resumed.reveal)).not.toContain("Alfa");
    }

    const retry = await resolveRound({
      attemptId: id, guestId: gid, ordinal: 1, action: "submit", value: "Alfa", requestId: "legacy-retry",
    });
    expect(retry.ok).toBe(true);
    if (retry.ok && retry.state.phase === "resolved") {
      expect(retry.state.reveal).not.toHaveProperty("exampleOnMiss");
      expect(JSON.stringify(retry.state.reveal)).not.toContain("Alfa");
    }
  });

  it("resolves a submission at or after the deadline as Time expired; refresh restores the deadline", async () => {
    const gid = await guest();
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const id = a.state.attemptId;
    // Refresh (state read) returns the same deadline.
    const before = await getAttemptState(gid, id);
    expect(before?.phase).toBe("armed");
    // Time travel past the 25s deadline.
    const dl = new Date((before as unknown as { deadlineAt: string }).deadlineAt);
    setClock(() => new Date(dl.getTime() + 1000));
    const late = await resolveRound({ attemptId: id, guestId: gid, ordinal: 1, requestId: "late", action: "submit", value: "Omega" });
    expect(late.ok).toBe(true);
    if (late.ok && late.state.phase === "resolved") {
      expect(late.state.reveal.outcome).toBe("timeout");
      expect(late.state.reveal.points).toBe(0);
    }
  });

  it("keeps answer keys out of armed round payloads", async () => {
    const gid = await guest();
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const json = JSON.stringify(a.state);
    for (const forbidden of ["Juliett", "Omegal", "Popokotea", "Kākāpō", "tier"]) {
      expect(json.includes(forbidden)).toBe(false);
    }
  });
});

describe("UTC rollover, finish window and archive", () => {
  it("a clock crossing midnight: round five stays on the old puzzle; the new day is independently available", async () => {
    const gid = await guest();
    setClock(() => new Date("2026-11-14T23:59:30.000Z"));
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const id = a.state.attemptId;
    expect(a.puzzle.date).toBe(D0);
    // Play rounds 1–3 quickly (clock fixed inside the deadlines).
    let state: AttemptStateDTO = a.state;
    const choices: (string | undefined)[] = ["Alfa", "Bravo", "Gammal"];
    for (let i = 1; i <= 3; i++) {
      const r = await resolveRound({ attemptId: id, guestId: gid, ordinal: i, requestId: `mid-${i}`, action: "submit", value: choices[i - 1] });
      if (!r.ok) throw new Error("resolve " + i + " failed");
      const adv = await advance(gid, id, i, `madv-${i}`);
      if (!adv.ok) throw new Error("advance " + i + " failed");
      state = adv.state;
    }
    // In round four as the clock crosses midnight.
    const r4 = await resolveRound({ attemptId: id, guestId: gid, ordinal: 4, requestId: "mid-4", action: "submit", value: "Kākāpō" });
    expect(r4.ok).toBe(true);
    // Cross midnight into the finish window, then advance to round five.
    setClock(() => new Date("2026-11-15T00:05:00.000Z"));
    expect(state.phase).toBe("armed");
    const adv4 = await advance(gid, id, 4, "madv-4");
    expect(adv4.ok).toBe(true);
    if (!adv4.ok || adv4.state.phase !== "armed") throw new Error("round 5 not armed after midnight");
    const r5 = await resolveRound({ attemptId: id, guestId: gid, ordinal: 5, requestId: "mid-5", action: "submit", value: "Juliett" });
    expect(r5.ok).toBe(true);
    const fin = await advance(gid, id, 5, "madv-5");
    expect(fin.ok).toBe(true);
    if (fin.ok && fin.state.phase === "completed") {
      expect(fin.state.recap.date).toBe(D0); // keeps its original UTC date
    }
    // Starting the new daily is independent.
    const b = await startOrResume(gid, "rarity", { mode: "daily" });
    expect(b.ok).toBe(true);
    if (b.ok) expect(b.puzzle.date).toBe(D1);
  });

  it("freezes an unfinished ranked record after the finish window and offers unranked replay", async () => {
    const gid = await guest();
    setClock(() => new Date("2026-11-14T23:59:30.000Z"));
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const id = a.state.attemptId;
    setClock(() => new Date("2026-11-15T01:30:00.000Z")); // past 00:30 UTC finish window
    const st = await getAttemptState(gid, id);
    expect(st?.phase).toBe("expired");
    // Archive start offers a fresh unranked attempt.
    const arch = await startOrResume(gid, "rarity", { date: D0, mode: "archive" });
    expect(arch.ok).toBe(true);
    if (arch.ok) expect(arch.state.phase).toBe("armed");
    if (arch.ok && arch.state.phase === "armed") {
      expect(arch.state.mode).toBe("archive");
    }
  });

  it("inside the finish window, archive start continues the ranked attempt (no archive sibling)", async () => {
    const gid = await guest();
    setClock(() => new Date("2026-11-14T23:00:00.000Z"));
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    setClock(() => new Date("2026-11-15T00:10:00.000Z"));
    const cont = await startOrResume(gid, "rarity", { date: D0, mode: "archive" });
    expect(cont.ok).toBe(true);
    if (cont.ok && cont.state.phase !== "completed") expect(cont.state.mode).toBe("daily");
  });

  it("archive attempts never affect the daily streak and completed archive opens the recap", async () => {
    const gid = await guest();
    const arch = await startOrResume(gid, "rarity", { date: "2026-11-10", mode: "archive" });
    expect(arch.ok).toBe(true);
    if (!arch.ok || arch.state.phase !== "armed") throw new Error("archive start failed");
    const id = arch.state.attemptId;
    const state = await playRounds(id, gid, ["Alfa", "Bravo", "Gammal", "Kākāpō", "Echo"], 1);
    expect(state.phase).toBe("completed");
    const streaks = await computeStreaks(gid, "rarity");
    expect(streaks.current).toBe(0); // archive runs never count
    // Completed archive run opens its recap, not a second attempt.
    const again = await startOrResume(gid, "rarity", { date: "2026-11-10", mode: "archive" });
    expect(again.ok).toBe(true);
    if (again.ok) expect(again.state.phase).toBe("completed");
  });

  it("E4: archive index shows the viewer's own ranked daily total, not archive replay totals", async () => {
    const gid = await guest();
    // Complete a ranked daily on D1.
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const fin = await playRounds(a.state.attemptId, gid, ["Alfa", "Bravo", "Gammal", "Kākāpō", "Echo"], 1);
    expect(fin.phase).toBe("completed");
    const rankedScore = fin.phase === "completed" ? fin.recap.total : null;
    expect(rankedScore).not.toBeNull();
    // Same guest completes an unranked archive replay of 2026-11-10.
    const arch = await startOrResume(gid, "rarity", { date: "2026-11-10", mode: "archive" });
    if (!arch.ok || arch.state.phase !== "armed") throw new Error("archive start failed");
    await playRounds(arch.state.attemptId, gid, ["Alfa", "Bravo", "Gammal", "Kākāpō", "Echo"], 1);
    // Advance the clock so D1 belongs to the archive index.
    setClock(() => new Date("2026-11-16T12:00:00.000Z"));
    const entries = await listArchiveIndex("rarity", gid);
    const daily = entries.find((e) => e.utcDate === D1);
    expect(daily?.guestState).toBe("completed");
    expect(daily?.guestMode).toBe("daily");
    expect(daily?.guestTotal).toBe(rankedScore); // own ranked total is shown (E4)
    const archived = entries.find((e) => e.utcDate === "2026-11-10");
    expect(archived?.guestState).toBe("completed");
    expect(archived?.guestMode).toBe("archive");
    expect(archived?.guestTotal).toBeNull(); // unranked replays stay private
    // Without a viewer, no totals are exposed.
    const anon = await listArchiveIndex("rarity");
    expect(anon.find((e) => e.utcDate === D1)?.guestTotal).toBeNull();
    resetClock();
  });

  it("five misses still earn completion and the streak", async () => {
    const gid = await guest();
    setClock(() => new Date("2026-11-14T23:59:00.000Z"));
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    await playRounds(a.state.attemptId, gid, [null, null, null, null, null], 1);
    const s = await computeStreaks(gid, "rarity");
    expect(s.current).toBeGreaterThanOrEqual(1);
  });
});

describe("sharing, comparison and collection", () => {
  it("share payload is spoiler-free; comparison needs viewer completion; revoke hides it", async () => {
    const owner = await guest();
    setClock(() => new Date("2026-11-14T23:59:00.000Z"));
    const a = await startOrResume(owner, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    await playRounds(a.state.attemptId, owner, ["Alfa", null, "Gammal", "Kākāpō", "Juliett"], 1);
    const created = await createShare(owner, a.state.attemptId, true);
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // A viewer who has not completed the same date sees no comparison detail.
    const viewer = await guest();
    const hidden = await getShare(created.token, viewer);
    expect(hidden).not.toBeNull();
    expect(hidden!.comparison?.enabled).toBe(true);
    expect(hidden!.comparison?.viewerCompleted).toBe(false);
    expect(hidden!.comparison?.rounds).toBeUndefined();
    expect(JSON.stringify(hidden)).not.toContain("Alfa");
    expect(JSON.stringify(hidden)).not.toContain("Juliett");

    // Owner view (has completed) gets comparison marks only, never answers.
    const own = await getShare(created.token, owner);
    expect(own!.comparison?.viewerCompleted).toBe(true);
    expect(JSON.stringify(own)).not.toContain("Alfa");

    // Spoiler-free text includes no answers.
    const { spoilerFreeText } = await import("@/server/services/share");
    const text = spoilerFreeText({
      gameSlug: "rarity", displayNumber: 1, date: D0, total: 175, maxTotal: 500,
      marks: own!.marks,
    });
    expect(text).not.toContain("Alfa");

    // Revoke; unknown/revoked tokens return null → neutral unavailable page.
    await revokeShare(owner, created.token);
    expect(await getShare(created.token, viewer)).toBeNull();
    expect(await getShare("nonexistent-token", viewer)).toBeNull();
  });

  it("records deep cut and top find unlocks once, keeping the first date and strongest tier", async () => {
    const gid = await guest();
    setClock(() => new Date("2026-11-14T23:59:00.000Z"));
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const choices = ["Zeta", "Brava", "Gammal", "Kākāpō", "Juliett"]; // Zeta deep_cut, Gammal? Gammal is common... use "Zetal" deep_cut, Popokotea top_find
    await playRounds(a.state.attemptId, gid, ["Zeta", "Delta", "Zetal", "Popokotea", "Juliett"], 1);
    const items = await listCollection(gid);
    const names = items.map((i) => i.canonical);
    expect(names).toContain("Zeta"); // deep cut
    expect(names).toContain("Popokotea"); // top find
    expect(names).not.toContain("Alfa"); // misses don't unlock
    const zeta = items.find((i) => i.canonical === "Zeta")!;
    expect(zeta.tierLabel).toBe("Deep cut");
    expect(zeta.findCount).toBe(1);
    expect(zeta.sourcePrompt).toContain("Alpha");
  });

  it("double advance never finalises twice or double-counts unlocks", async () => {
    const gid = await guest();
    setClock(() => new Date("2026-11-14T23:59:00.000Z"));
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const id = a.state.attemptId;
    await playRounds(id, gid, ["Zeta", "Brava", "Zetal", "Popokotea", "Juliett"], 1);
    // Second final advance: idempotent.
    const dup = await advance(gid, id, 5, "again");
    expect(dup.ok).toBe(true);
    if (dup.ok && dup.state.phase === "completed") expect(dup.state.recap.total).toBe(415);
    const zeta = (await listCollection(gid)).find((i) => i.canonical === "Zeta")!;
    expect(zeta.findCount).toBe(1);
  });

  it("second tab cannot submit another answer to a completed round", async () => {
    const gid = await guest();
    setClock(() => new Date("2026-11-14T23:59:00.000Z"));
    const a = await startOrResume(gid, "rarity", { mode: "daily" });
    if (!a.ok || a.state.phase !== "armed") throw new Error("start failed");
    const id = a.state.attemptId;
    await resolveRound({ attemptId: id, guestId: gid, ordinal: 1, requestId: "t1", action: "submit", value: "Zeta" });
    // Same ordinal, different tab/request: cannot alter the answer.
    const r2 = await resolveRound({ attemptId: id, guestId: gid, ordinal: 1, requestId: "t2", action: "submit", value: "Omega" });
    expect(r2.ok).toBe(true);
    if (r2.ok && r2.state.phase === "resolved") {
      expect(r2.state.reveal.acceptedAnswer?.canonical).toBe("Zeta"); // original outcome preserved
    }
  });
});

describe("content validation", () => {
  it("fails on duplicate normalised keys across distinct entities", async () => {
    const bad = path.resolve("tests/fixtures/bad-duplicate-keys.json");
    fs.mkdirSync(path.dirname(bad), { recursive: true });
    fs.writeFileSync(
      bad,
      JSON.stringify({
        _meta: { name: "Bad duplicate keys (fixture validation test)" },
        puzzles: [
          {
            utcDate: "2026-11-01",
            prompts: Array.from({ length: 5 }, (_, i) => ({
              promptKey: `dup-test-${i}`,
              category: `C${i}`,
              prompt: "x",
              scope: "x",
              answers: [
                { entityKey: "a", canonical: "Kiwi", tier: "common" },
                { entityKey: "b", canonical: "kiwi", tier: "top_find" },
              ],
            })),
          },
        ],
      }),
    );
    await expect(importFile(pool, bad)).rejects.toThrow(/multiple entities|VALIDATION/);
  });

  it("fails a live file whose prompt has fewer than five answers", async () => {
    const bad = path.resolve("tests/fixtures/bad-thin-bank.json");
    fs.writeFileSync(
      bad,
      JSON.stringify({
        _meta: { name: "Live thin bank test", live: true },
        puzzles: [
          {
            utcDate: "2026-11-02",
            prompts: Array.from({ length: 5 }, (_, i) => ({
              promptKey: `thin-${i}`,
              category: `C${i}`,
              prompt: "x",
              scope: "x",
              answers: [
                { entityKey: "a", canonical: "Only one", tier: "common" },
                { entityKey: "b", canonical: "Two", tier: "top_find" },
              ],
            })),
          },
        ],
      }),
    );
    await expect(importFile(pool, bad)).rejects.toThrow();
  });
});

describe("importer: live import promotes a same-date staged fixture", () => {
  it("promotes the scheduled row to published with an allocated number", async () => {
    // A non-live file stages the date as a fixture…
    const raw = JSON.parse(fs.readFileSync(path.resolve("content/rarity/demo-live.json"), "utf8")) as Record<string, unknown>;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dk-imp-"));
    const stagedPath = path.join(dir, "staged.json");
    fs.writeFileSync(
      stagedPath,
      JSON.stringify({ ...raw, _meta: { ...(raw._meta as object), name: "demo-fixture", live: false } }),
    );
    await importFile(pool, stagedPath);
    const today = new Date().toISOString().slice(0, 10);
    let row = await pool.query<{ status: string; display_number: number | null; fixture: boolean }>(
      "SELECT status, display_number FROM puzzles WHERE game_slug = 'rarity' AND utc_date = $1",
      [today],
    );
    expect(row.rows[0]!.status).toBe("scheduled");
    expect(row.rows[0]!.display_number).toBeNull();

    // …then the live demo import for TODAY promotes it instead of silently
    // leaving the day unpublished (the 2026-11-17/18 dev incident).
    const livePath = path.join(dir, "live.json");
    fs.writeFileSync(livePath, JSON.stringify(raw));
    await importFile(pool, livePath);
    row = await pool.query(
      "SELECT status, display_number, fixture FROM puzzles WHERE game_slug = 'rarity' AND utc_date = $1",
      [today],
    );
    expect(row.rows[0]!.status).toBe("published");
    expect(row.rows[0]!.display_number).not.toBeNull();
    expect(row.rows[0]!.fixture).toBe(false);
  });
});

describe("production daily release", () => {
  it("stages imports and publishes only matching revisions, atomically and once", async () => {
    const source = JSON.parse(fs.readFileSync(path.resolve("content/rarity/demo-live.json"), "utf8")) as ContentFile;
    const dates = ["2090-11-11", "2090-11-12"];
    const puzzles = dates.map((utcDate) => ({ ...source.puzzles[0]!, utcDate, displayNumber: 99 }));
    const filePath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "dk-release-")), "approved.json");
    const previousDeployment = process.env.DK_DEPLOYMENT;
    try {
      process.env.DK_DEPLOYMENT = "production";
      fs.writeFileSync(filePath, JSON.stringify({ _meta: { name: "Editorial sample", live: true, approvedBy: "Release reviewer" }, puzzles }));
      await importFile(pool, filePath);
    } finally {
      if (previousDeployment === undefined) delete process.env.DK_DEPLOYMENT;
      else process.env.DK_DEPLOYMENT = previousDeployment;
    }
    const read = async () => (await pool.query<{ status: string; display_number: number | null; fixture: boolean }>(
      "SELECT status, display_number, fixture FROM puzzles WHERE game_slug = 'rarity' AND utc_date = ANY($1::date[]) ORDER BY utc_date",
      [dates],
    )).rows;
    const staged = await read();
    expect(staged).toEqual(dates.map(() => ({ status: "scheduled", display_number: null, fixture: true })));

    const second = puzzles[1]!;
    const revised = { ...second, prompts: second.prompts.map((prompt) => ({ ...prompt, scope: `${prompt.scope} Edited.` })) };
    await expect(publishStagedPuzzles([puzzles[0]!, revised])).rejects.toThrow(/differs from the reviewed file/);
    expect(await read()).toEqual(staged);

    const results = await Promise.all([publishStagedPuzzles(puzzles), publishStagedPuzzles(puzzles)]);
    expect(results.flat()).toHaveLength(2);
    const published = await read();
    expect(published.map((row) => [row.status, row.fixture])).toEqual(dates.map(() => ["published", false]));
    expect(published[1]!.display_number).toBe(published[0]!.display_number! + 1);
  });
});

describe("Daily Dig renewal", () => {
  const firstDay = "2091-12-31";
  const dates = Array.from({ length: 14 }, (_, i) => addDays(firstDay, i));
  const source = JSON.parse(fs.readFileSync(path.resolve("content/rarity/demo-live.json"), "utf8")) as ContentFile;
  const batch: ContentFile = {
    _meta: { name: "Editorial renewal sample", approvedBy: "Release reviewer", approvedAt: "2091-12-30" },
    puzzles: [addDays(firstDay, -1), ...dates].reverse()
      .map((utcDate) => ({ ...source.puzzles[0]!, utcDate })),
  };

  it("requires approval and checks staged revisions before changing any date", async () => {
    const date = "2092-12-30";
    const puzzle = { ...source.puzzles[0]!, utcDate: addDays(date, 1) };
    const reviewBatch = { ...batch, puzzles: [{ ...puzzle, utcDate: date }, puzzle] };
    const revised = { ...puzzle, prompts: puzzle.prompts.map((prompt) => ({ ...prompt, scope: "Edited." })) };
    await expect(renewDailyDigs({ ...reviewBatch, _meta: { name: "Editorial draft" } }, date, true))
      .rejects.toThrow(/records no approval/);
    await storePuzzles(pool, [revised], false, date);
    await expect(renewDailyDigs(reviewBatch, date, true)).rejects.toThrow(/differs from the reviewed file/);
    expect(await getPublishedPuzzle("rarity", date)).toBeNull();
  });

  it("reports calendar gaps including staged-only rows, then queues once and rolls over at midnight", async () => {
    const gaps = [dates[0]!, dates[7]!, dates[13]!];
    await storePuzzles(pool, [{ ...source.puzzles[0]!, utcDate: gaps[2]! }], false, firstDay);
    const partial = { ...batch, puzzles: batch.puzzles.filter((puzzle) => !gaps.includes(puzzle.utcDate)) };
    const preview = await renewDailyDigs(partial, firstDay, false);
    expect(preview.gaps).toEqual(gaps);
    expect(preview.pending).toHaveLength(11);
    expect(await getPublishedPuzzle("rarity", dates[1]!)).toBeNull();

    const results = await Promise.all([
      renewDailyDigs(batch, firstDay, true),
      renewDailyDigs(batch, firstDay, true),
    ]);
    expect(results.flatMap((result) => result.published)).toHaveLength(14);
    expect(results.map((result) => result.gaps)).toEqual([[], []]);
    expect(await getPublishedPuzzle("rarity", addDays(firstDay, -1))).toBeNull();
    expect((await renewDailyDigs(batch, dates[1]!, false)).gaps).toEqual([addDays(firstDay, 14)]);

    try {
      setClock(() => new Date(`${firstDay}T23:59:59.999Z`));
      const previous = await getPublishedPuzzle("rarity");
      expect(previous?.utcDate).toBe(firstDay);
      const id = await guest();
      expect(await startOrResume(id, "rarity", { mode: "archive", date: dates[1]! }))
        .toMatchObject({ ok: false, code: "not-archive" });
      setClock(() => new Date(`${dates[1]}T00:00:00.000Z`));
      const current = await getPublishedPuzzle("rarity");
      expect(current?.utcDate).toBe(dates[1]);
      expect(current?.displayNumber).toBe(previous!.displayNumber! + 1);
      expect(await startOrResume(id, "rarity", { mode: "daily" }))
        .toMatchObject({ ok: true, puzzle: { date: dates[1] } });
    } finally {
      resetClock();
    }
  });
});
