/**
 * Answers-doc release command gates (E38, commitment 2) and shared limiter
 * (A12). The release gates are pure functions; the DB limiter runs against
 * the integration database.
 */
import { describe, expect, it, afterAll, afterEach, beforeAll } from "vitest";
import { checkRelease, verifyReleaseStatus } from "../scripts/release";
import type { ContentFile } from "../scripts/release";
import { runMigrations } from "../src/server/db/migrate";
import { stopDb } from "../src/server/db/client";

function file(overrides: Partial<ContentFile> = {}): ContentFile {
  return {
    _meta: { name: "batch1-drafts", approvedBy: "Jack", approvedAt: "2026-11-16" },
    puzzles: [{ utcDate: "2027-01-01", prompts: [] }],
    ...overrides,
  };
}

describe("release command gates (answers doc commitment 2 / E38)", () => {
  const today = "2026-11-16";

  it("accepts approved content with explicit future dates", () => {
    const r = checkRelease(file(), today);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.dates).toEqual(["2027-01-01"]);
  });

  it("refuses content without recorded approval", () => {
    const f = file({ _meta: { name: "batch1-drafts", approvedBy: undefined } });
    const r = checkRelease(f, today);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.refusal).toMatch(/records no approval/);
  });

  it("refuses demo/fixture files even if approved", () => {
    const r = checkRelease(file({ _meta: { name: "demo-live", approvedBy: "Jack" } }), today);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.refusal).toMatch(/demo\/fixture/);
  });

  it("refuses a missing, invalid or future approval date", () => {
    for (const approvedAt of [undefined, "2026-02-30", "2026-11-17"]) {
      const r = checkRelease(file({ _meta: { name: "editorial batch", approvedBy: "Editor", approvedAt } }), today);
      expect(r).toMatchObject({ ok: false, refusal: expect.stringContaining("actual review date") });
    }
  });

  it("refuses TODAY", () => {
    const r = checkRelease(file({ puzzles: [{ utcDate: "TODAY", prompts: [] }] }), today);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.refusal).toMatch(/TODAY/);
  });

  it("refuses malformed and past dates", () => {
    const bad = checkRelease(file({ puzzles: [{ utcDate: "2026-1-1", prompts: [] }] }), today);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.refusal).toMatch(/Invalid date/);
    const impossible = checkRelease(file({ puzzles: [{ utcDate: "2027-02-30", prompts: [] }] }), today);
    expect(impossible.ok).toBe(false);
    const past = checkRelease(file({ puzzles: [{ utcDate: "2026-11-15", prompts: [] }] }), today);
    expect(past.ok).toBe(false);
    if (!past.ok) expect(past.refusal).toMatch(/in the past/);
  });

  it("refuses empty and duplicate-date files", () => {
    const empty = checkRelease(file({ puzzles: [] }), today);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.refusal).toMatch(/No puzzles/);
    const dupe = checkRelease(
      file({ puzzles: [{ utcDate: "2027-01-01", prompts: [] }, { utcDate: "2027-01-01", prompts: [] }] }),
      today,
    );
    expect(dupe.ok).toBe(false);
    if (!dupe.ok) expect(dupe.refusal).toMatch(/Duplicate/);
  });
});

describe("live release verification", () => {
  it("rejects HTTP errors and missing or stale Daily Dig responses", async () => {
    const date = "2026-11-22";
    await expect(verifyReleaseStatus(Response.json({ ok: true }, { status: 503 }))).rejects.toThrow("HTTP 503");
    await expect(verifyReleaseStatus(Response.json({ ok: false }), date)).rejects.toThrow("did not report success");
    await expect(verifyReleaseStatus(Response.json({ ok: true, puzzle: { date: "2026-11-21" } }), date)).rejects.toThrow(date);
    await expect(verifyReleaseStatus(Response.json({ ok: true, puzzle: null }), date)).rejects.toThrow(date);
    await expect(verifyReleaseStatus(Response.json({ ok: true, puzzle: { date }, archive: [] }), date)).resolves.toBe(`today=${date}, archive entries=0`);
  });
});

describe("shared PostgreSQL rate limiter (A12, DK_LIMITER=db)", () => {
  const prev = process.env.DK_LIMITER;
  beforeAll(async () => {
    // The rate_limit_counters table ships with migration 0003.
    await runMigrations();
  });
  afterAll(async () => {
    await stopDb();
  });
  afterEach(() => {
    if (prev === undefined) delete process.env.DK_LIMITER;
    else process.env.DK_LIMITER = prev;
  });

  it("counts hits across calls against the same window in the database", async () => {
    process.env.DK_LIMITER = "db";
    const { rateLimit } = await import("@/server/http");
    const key = `test:${Math.random().toString(36).slice(2)}`;
    expect(await rateLimit(key, 2, 60_000)).toBe(true);
    expect(await rateLimit(key, 2, 60_000)).toBe(true);
    expect(await rateLimit(key, 2, 60_000)).toBe(false);
    // A different key is independently allowed.
    expect(await rateLimit(`${key}-b`, 2, 60_000)).toBe(true);
  });
});
