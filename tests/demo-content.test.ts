/** Answers-doc commitment 2: tests against the current demo file. The demo
 *  file must stay valid for local play, and must be rejected as a production
 *  release (content isolation). */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { addDays } from "@/domain/clock";
import { validate, assertEnvironmentAllowed } from "../scripts/import";
import type { ContentFile } from "../scripts/import";

const demoLive = JSON.parse(
  readFileSync(resolve(__dirname, "../content/rarity/demo-live.json"), "utf8"),
) as ContentFile;
const demoArchive = JSON.parse(
  readFileSync(resolve(__dirname, "../content/rarity/demo-archive.json"), "utf8"),
) as ContentFile;

it("validates the 14-day Daily Dig launch schedule", () => {
  const drafts = JSON.parse(
    readFileSync(resolve(__dirname, "../content/rarity/batch1-drafts.json"), "utf8"),
  ) as ContentFile;
  expect(() => validate(drafts)).not.toThrow();
  const dates = drafts.puzzles.map(({ utcDate }) => utcDate).sort();
  expect(dates).toEqual(Array.from({ length: 14 }, (_, index) => addDays("2026-11-22", index)));
  for (const puzzle of drafts.puzzles) {
    for (const prompt of puzzle.prompts) {
      expect(prompt.answers.length, prompt.promptKey).toBeGreaterThanOrEqual(5);
    }
  }
});

describe("demo content file (answers-doc commitment 2)", () => {
  it("passes validation for local play", () => {
    expect(() => validate(demoLive)).not.toThrow();
    expect(() => validate(demoArchive)).not.toThrow();
    expect(validate(demoLive).isLive).toBe(true);
    // Commitment 3: entity keys are consistent — one key, one display name.
  });

  it("keeps distinct films distinct: Happy Death Day 2U is not an alias of Happy Death Day", () => {
    const answers = demoLive.puzzles
      .flatMap((p) => p.prompts)
      .flatMap((pr) => pr.answers);
    const hdd = answers.find((a) => a.entityKey === "happy-death-day")!;
    const hdd2 = answers.find((a) => a.entityKey === "happy-death-day-2u")!;
    expect(hdd2).toBeDefined();
    expect(hdd.aliases ?? []).not.toContain("happy death day 2u");
    expect(hdd2.canonical).toBe("Happy Death Day 2U");
  });

  it("is rejected from a production environment (content isolation)", () => {
    const prev = process.env.DK_DEPLOYMENT;
    process.env.DK_DEPLOYMENT = "production";
    try {
      expect(() => assertEnvironmentAllowed(demoLive)).toThrow(/not approved content/);
    } finally {
      if (prev === undefined) delete process.env.DK_DEPLOYMENT;
      else process.env.DK_DEPLOYMENT = prev;
    }
  });

  it("entity keys map to exactly one display name game-wide (collection identity)", () => {
    for (const file of [demoLive, demoArchive]) {
      const names = new Map<string, string>();
      for (const p of file.puzzles) {
        for (const pr of p.prompts) {
          for (const a of pr.answers) {
            const prev = names.get(a.entityKey);
            expect(prev === undefined || prev === a.canonical, `entityKey ${a.entityKey} reused for ${prev} and ${a.canonical}`).toBe(true);
            names.set(a.entityKey, a.canonical);
          }
        }
      }
    }
  });
});
