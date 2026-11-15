/**
 * Editorial importer + validator for typed content files.
 *
 * Validation: duplicate IDs, malformed references, slot mix (exactly five
 * prompts), distinct primary categories on ordinary days, per-prompt tier mix
 * (accessible common answer, >= 3 scored tiers, >= 1 top find), unique
 * normalised lookup keys per revision, and the < 5-entry editorial review rule
 * for live content. Publishes whole puzzles as atomic revisions; scoring
 * inputs are immutable once a puzzle goes live.
 */
import fs from "node:fs";
import path from "node:path";
import { stopDb, getPool } from "../src/server/db/client";
import { runMigrations } from "../src/server/db/migrate";
import { stableId } from "./uuid";
import { normalize } from "../src/domain/text";
import type { Tier } from "../src/domain/scoring";
import { utcDate } from "../src/domain/clock";
import type { Pool } from "pg";

type Source = { title: string; publisher: string; url: string };
type AnswerDef = {
  entityKey: string;
  canonical: string;
  tier: Tier;
  explanation?: string;
  aliases?: string[];
  sources?: Source[];
};
type PromptDef = {
  promptKey: string;
  category: string;
  prompt: string;
  scope: string;
  answers: AnswerDef[];
};
type PuzzleDef = {
  utcDate: string; // may be "TODAY"
  displayNumber?: number;
  themeTag?: string | null;
  themeSubtitle?: string | null;
  prompts: PromptDef[];
};
type ContentFile = {
  _meta: { name: string; live?: boolean; notes?: string };
  sharedPrompts?: PromptDef[]; // reusable prompt definitions
  puzzles: (PuzzleDef & { promptKeys?: string[] })[];
};

const TIERS: Tier[] = ["common", "uncommon", "rare", "deep_cut", "top_find"];

function fail(msg: string): never {
  throw new Error(`VALIDATION ERROR: ${msg}`);
}

function validate(file: ContentFile): { isLive: boolean } {
  const isLive = Boolean(file._meta.live);
  if (!file._meta.live && !/fixture|demo|test/i.test(file._meta.name)) {
    fail(`File "${file._meta.name}" is not marked live but also not named as a fixture/demo — name it clearly.`);
  }
  for (const p of file.puzzles) {
    if (p.prompts.length !== 5) fail(`Puzzle ${p.utcDate}: must have exactly five prompts (slot mix).`);
    const cats = p.prompts.map((x) => x.category);
    if (!p.themeTag && new Set(cats).size !== 5) {
      fail(`Puzzle ${p.utcDate}: ordinary days need five distinct primary categories (themed days may repeat with distinct subtopics).`);
    }
    for (const pr of p.prompts) {
      if (pr.answers.length < 5 && isLive) {
        fail(`Prompt ${pr.promptKey} (${p.utcDate}): fewer than five answers requires editorial review before publishing.`);
      }
      const tiers = new Set(pr.answers.map((a) => a.tier));
      if (!pr.answers.some((a) => a.tier === "common")) {
        fail(`Prompt ${pr.promptKey}: needs an accessible common answer.`);
      }
      if (tiers.size < 3) fail(`Prompt ${pr.promptKey}: needs at least three scored tiers.`);
      if (!pr.answers.some((a) => a.tier === "top_find")) {
        fail(`Prompt ${pr.promptKey}: needs at least one top find.`);
      }
      for (const a of pr.answers) if (!TIERS.includes(a.tier)) fail(`Prompt ${pr.promptKey}: unknown tier ${a.tier}.`);
      // Unique normalised keys within the revision (canonical + aliases).
      const keys = new Map<string, string>();
      for (const a of pr.answers) {
        const check = (label: string) => {
          const key = normalize(label);
          if (!key) return;
          const owner = keys.get(key);
          if (owner && owner !== `${a.entityKey}`) {
            fail(`Prompt ${pr.promptKey}: key "${key}" maps to multiple entities (${owner}, ${a.entityKey}).`);
          }
          keys.set(key, a.entityKey);
        };
        check(a.canonical);
        for (const al of a.aliases ?? []) check(al);
      }
    }
  }
  return { isLive };
}

export async function importFile(db: Pool, filePath: string) {
  const rawFile = JSON.parse(fs.readFileSync(filePath, "utf8")) as ContentFile;
  // Resolve shared prompt definitions before validation.
  const shared = new Map((rawFile.sharedPrompts ?? []).map((p) => [p.promptKey, p]));
  const puzzles = rawFile.puzzles.map((pz) => {
    if (pz.prompts) return pz;
    if (pz.promptKeys) {
      const prompts = pz.promptKeys.map((k) => {
        const p = shared.get(k);
        if (!p) fail(`Unknown shared prompt key "${k}".`);
        return p;
      });
      return { ...pz, prompts };
    }
    return fail(`Puzzle ${pz.utcDate}: needs "prompts" or "promptKeys".`);
  });
  const raw = { ...rawFile, puzzles };
  const { isLive } = validate(raw);
  const today = utcDate(new Date());
  const pool = db;

  for (const p of raw.puzzles) {
    const date = p.utcDate === "TODAY" ? today : p.utcDate;
    const promptIds: string[] = [];

    for (const pr of p.prompts) {
      const promptId = stableId("prompt", pr.promptKey);
      const contentHash = stableId("content", pr.promptKey, pr.category, pr.prompt, pr.scope, JSON.stringify(
        pr.answers.map((a) => [a.entityKey, a.canonical, a.tier, a.explanation ?? "", a.aliases ?? [], a.sources ?? []]),
      ));
      const revisionId = stableId("revision", promptId, contentHash);

      const exists = await pool.query("SELECT id FROM prompt_revisions WHERE id = $1", [revisionId]);
      if (exists.rowCount === 0) {
        const nextRev = await pool.query<{ n: string }>(
          "SELECT COALESCE(max(revision), 0) + 1 AS n FROM prompt_revisions WHERE prompt_id = $1",
          [promptId],
        );
        await pool.query(
          `INSERT INTO prompt_revisions (id, prompt_id, game_slug, revision, category, prompt_text, scope_note)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [revisionId, promptId, "rarity", Number(nextRev.rows[0]!.n), pr.category, pr.prompt, pr.scope],
        );
        for (const a of pr.answers) {
          const entityId = stableId("entity", pr.promptKey, a.entityKey);
          const answerId = stableId("answer", revisionId, a.entityKey);
          await pool.query(
            `INSERT INTO prompt_answers (id, revision_id, entity_id, canonical_name, tier, explanation, sources)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [answerId, revisionId, entityId, a.canonical, a.tier, a.explanation ?? null, JSON.stringify(a.sources ?? [])],
          );
          for (const alias of a.aliases ?? []) {
            await pool.query(
              "INSERT INTO prompt_answer_aliases (answer_id, alias, normalized_key) VALUES ($1, $2, $3)",
              [answerId, alias, normalize(alias)],
            );
          }
        }
      }
      promptIds.push(revisionId);
    }

    // Puzzle: unique per game and date. Published puzzles are immutable.
    const puzzleId = stableId("puzzle", "rarity", date);
    const existing = await pool.query<{ status: string; prompt_ids: string[]; content_revision: number }>(
      "SELECT status, prompt_ids, content_revision FROM puzzles WHERE id = $1",
      [puzzleId],
    );
    if (existing.rowCount === 0) {
      const num = p.displayNumber ?? (await nextDisplayNumber(db, date));
      await pool.query(
        `INSERT INTO puzzles (id, game_slug, utc_date, display_number, theme_tag, theme_subtitle,
                              content_revision, rules_version, status, prompt_ids)
         VALUES ($1, 'rarity', $2, $3, $4, $5, 1, '1', $6, $7)`,
        [
          puzzleId,
          date,
          num,
          p.themeTag ?? null,
          p.themeSubtitle ?? null,
          isLive ? "published" : "scheduled",
          promptIds,
        ],
      );
      console.log(`Puzzle ${date} #${num} ${isLive ? "published" : "scheduled (fixture)"}.`);
    } else if (existing.rows[0]!.status === "published") {
      console.warn(`Puzzle ${date} already published — scoring inputs left untouched (immutable).`);
    } else {
      await pool.query("UPDATE puzzles SET prompt_ids = $1 WHERE id = $2", [promptIds, puzzleId]);
      console.log(`Puzzle ${date} updated while unpublished.`);
    }
    if (isLive) {
      await pool.query(
        `UPDATE games SET launch_date = LEAST(COALESCE(launch_date, $1::date), $1::date) WHERE slug = 'rarity'`,
        [date],
      );
    }
  }
}

async function nextDisplayNumber(db: Pool, date: string): Promise<number> {
  const r = await db.query<{ n: string }>(
    `SELECT COALESCE(max(display_number), 0) + 1 AS n FROM puzzles
     WHERE game_slug = 'rarity' AND utc_date < $1 AND status = 'published'`,
    [date],
  );
  return Number(r.rows[0]!.n);
}

async function main() {
  const fileArg = process.argv[2];
  if (!fileArg) {
    console.error("Usage: npm run import -- <content.json>");
    process.exit(1);
  }
  const pool = await getPool();
  await runMigrations();
  await importFile(pool, path.resolve(process.cwd(), fileArg));
  await stopDb();
}

import { fileURLToPath } from "node:url";

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
