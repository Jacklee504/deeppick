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
import type { Pool, PoolClient } from "pg";

type Source = { title: string; publisher: string; url: string };
const REVIEW_CONCERNS = ["ambiguous", "regional_familiarity", "weak_evidence"] as const;
type AnswerReview = {
  rarityReason: string;
  concerns: (typeof REVIEW_CONCERNS)[number][];
  resolution?: string;
};
export type AnswerDef = {
  entityKey: string;
  canonical: string;
  tier: Tier;
  explanation?: string;
  aliases?: string[];
  sources?: Source[];
  review?: AnswerReview;
};
export type PromptDef = {
  promptKey: string;
  category: string;
  prompt: string;
  scope: string;
  answers: AnswerDef[];
};
export type PuzzleDef = {
  utcDate: string; // may be "TODAY"
  displayNumber?: number;
  themeTag?: string | null;
  themeSubtitle?: string | null;
  /** E12: dated editorial correction, shown on affected recaps. */
  correctionNote?: string;
  correctionDate?: string;
  prompts: PromptDef[];
};
export type ContentFile = {
  _meta: {
    name: string;
    live?: boolean;
    notes?: string;
    /** Release command (E38): publish requires recorded approval. */
    approvedBy?: string;
    approvedAt?: string;
    answerReviewVersion?: 1;
  };
  sharedPrompts?: PromptDef[]; // reusable prompt definitions
  puzzles: (PuzzleDef & { promptKeys?: string[] })[];
};

const TIERS: Tier[] = ["common", "uncommon", "rare", "deep_cut", "top_find"];

function fail(msg: string): never {
  throw new Error(`VALIDATION ERROR: ${msg}`);
}

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function validateAnswerReview(promptKey: string, answer: AnswerDef, required: boolean): void {
  if (!required && answer.review === undefined) return;
  const label = `Prompt ${promptKey}, answer "${answer.canonical}"`;
  if (!Array.isArray(answer.sources) || !answer.sources.length || !answer.sources.every((source) =>
    source && hasText(source.title) && hasText(source.publisher) && hasText(source.url) &&
    ["https:", "http:"].includes(URL.parse(source.url)?.protocol ?? ""),
  )) {
    fail(`${label}: supply an eligibility source with title, publisher and an HTTP(S) URL.`);
  }
  const review = answer.review;
  if (!review || !hasText(review.rarityReason) || !Array.isArray(review.concerns) ||
      !review.concerns.every((concern) => REVIEW_CONCERNS.includes(concern))) {
    fail(`${label}: record a rarity rationale and a review concerns list.`);
  }
  if (review.concerns.length && !hasText(review.resolution)) {
    fail(`${label}: resolve flagged editorial concerns before importing.`);
  }
}

export function validate(file: ContentFile): { isLive: boolean; isApproved: boolean } {
  const isLive = Boolean(file._meta.live);
  const isApproved = Boolean(file._meta.approvedBy);
  if (file._meta.answerReviewVersion !== undefined && file._meta.answerReviewVersion !== 1) {
    fail("Unsupported answerReviewVersion.");
  }
  if (file._meta.live && !isApproved && !/demo|fixture|test/i.test(file._meta.name)) {
    fail(
      `File "${file._meta.name}" is marked live but records no approval. Demo files must be named demo/fixture/test; ` +
        `approved content must carry _meta.approvedBy (published via scripts/release.ts).`,
    );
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
      const entities = new Set<string>();
      for (const a of pr.answers) {
        if (!hasText(a.entityKey) || !hasText(a.canonical) || !normalize(a.canonical)) {
          fail(`Prompt ${pr.promptKey}: every answer needs an entity key and a canonical label.`);
        }
        if (entities.has(a.entityKey)) {
          fail(`Prompt ${pr.promptKey}: entity "${a.entityKey}" is listed twice; put alternate names in aliases.`);
        }
        entities.add(a.entityKey);
        validateAnswerReview(pr.promptKey, a, file._meta.answerReviewVersion === 1);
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
  // Commitment 3: entity keys are game-wide stable collection identifiers.
  // The same key must always denote the same entity; display names may repeat
  // across distinct entities, and the same entity may appear in many prompts.
  const entityNames = new Map<string, string>();
  for (const p of file.puzzles) {
    for (const pr of p.prompts) {
      for (const a of pr.answers) {
        const prev = entityNames.get(a.entityKey);
        if (prev && prev !== a.canonical) {
          fail(`Entity key "${a.entityKey}" maps to different display names "${prev}" and "${a.canonical}" — use distinct keys per entity.`);
        }
        entityNames.set(a.entityKey, a.canonical);
      }
    }
  }
  return { isLive, isApproved };
}

/** Commitment 2: demo/fixture files publish only in local or isolated staging
 *  environments. Production accepts approved content only, via the dedicated
 *  release command (scripts/release.ts). */
export function assertEnvironmentAllowed(file: ContentFile): void {
  if (process.env.DK_DEPLOYMENT === "production" && (
    !file._meta.live || !file._meta.approvedBy?.trim() || /demo|fixture|test/i.test(file._meta.name)
  )) {
    fail(`File "${file._meta.name}" is not approved content. Production accepts approved content only, via scripts/release.ts.`);
  }
}

export function resolvePromptReferences(file: ContentFile): ContentFile {
  const shared = new Map((file.sharedPrompts ?? []).map((p) => [p.promptKey, p]));
  const puzzles = file.puzzles.map((pz) => {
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
  return { ...file, puzzles };
}

export function promptRevisionId(prompt: PromptDef): string {
  const promptId = stableId("prompt", prompt.promptKey);
  const contentHash = stableId("content", prompt.promptKey, prompt.category, prompt.prompt, prompt.scope, JSON.stringify(
    prompt.answers.map((a) => {
      const fields = [a.entityKey, a.canonical, a.tier, a.explanation ?? "", a.aliases ?? [], a.sources ?? []];
      return a.review
        ? [...fields, [a.review.rarityReason, a.review.concerns, a.review.resolution ?? ""]]
        : fields;
    }),
  ));
  return stableId("revision", promptId, contentHash);
}

export async function importFile(db: Pool, filePath: string) {
  const rawFile = JSON.parse(fs.readFileSync(filePath, "utf8")) as ContentFile;
  assertEnvironmentAllowed(rawFile);
  const raw = resolvePromptReferences(rawFile);
  const { isLive } = validate(raw);
  const publish = isLive && process.env.DK_DEPLOYMENT !== "production";
  await storePuzzles(db, raw.puzzles, publish, utcDate(new Date()));
}

/** Store validated puzzles. The renewal path supplies a transaction client. */
export async function storePuzzles(
  pool: Pool | PoolClient,
  puzzles: PuzzleDef[],
  publish: boolean,
  today: string,
) {
  for (const p of puzzles) {
    const date = p.utcDate === "TODAY" ? today : p.utcDate;
    const promptIds: string[] = [];

    for (const pr of p.prompts) {
      const promptId = stableId("prompt", pr.promptKey);
      const revisionId = promptRevisionId(pr);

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
          // Commitment 3: entity IDs are game-wide stable collection keys, not
          // prompt-local. Collection counts and first-find dates survive
          // prompts reusing an entity and survive content corrections.
          const entityId = stableId("entity", "rarity", a.entityKey);
          const answerId = stableId("answer", revisionId, a.entityKey);
          await pool.query(
            `INSERT INTO prompt_answers (id, revision_id, entity_id, canonical_name, tier, explanation, sources, editorial_review)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [answerId, revisionId, entityId, a.canonical, a.tier, a.explanation ?? null,
              JSON.stringify(a.sources ?? []), a.review ? JSON.stringify(a.review) : null],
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
    const existing = await pool.query<{ status: string; display_number: number | null }>(
      "SELECT status, display_number FROM puzzles WHERE id = $1",
      [puzzleId],
    );
    if (existing.rowCount === 0) {
      // Commitment 4 / A9: staged puzzles carry no display number; one is
      // allocated once at publication, atomically, backed by the unique index
      // on (game_slug, display_number). Published numbers are never recomputed.
      const num = publish ? p.displayNumber ?? await nextDisplayNumber(pool) : null;
      const backfill = publish && (await maxPublishedDate(pool)) > date;
      await pool.query(
        `INSERT INTO puzzles (id, game_slug, utc_date, display_number, theme_tag, theme_subtitle,
                              content_revision, rules_version, status, prompt_ids, backfill,
                              fixture, correction_note, correction_date)
         VALUES ($1, 'rarity', $2, $3, $4, $5, 1, '1', $6, $7, $8, $9, $10, $11)`,
        [
          puzzleId,
          date,
          num,
          p.themeTag ?? null,
          p.themeSubtitle ?? null,
          publish ? "published" : "scheduled",
          promptIds,
          backfill,
          // Commitment 2: unapproved insertions are fixtures, never releases.
          !publish,
          p.correctionNote ?? null,
          p.correctionDate ?? null,
        ],
      );
      console.log(`Puzzle ${date} ${num !== null ? `#${num} ` : ""}${publish ? "published" : "scheduled"}${backfill ? " (archive-only backfill)" : ""}.`);
    } else if (existing.rows[0]!.status === "published") {
      console.warn(`Puzzle ${date} already published — scoring inputs left untouched (immutable).`);
    } else if (publish) {
      // Live demo/staging import for a date that a staged fixture occupies
      // (e.g. TODAY colliding with a scheduled batch): promote the local row.
      const num = p.displayNumber ?? (await nextDisplayNumber(pool));
      const backfill = (await maxPublishedDate(pool)) > date;
      await pool.query(
        `UPDATE puzzles
         SET prompt_ids = $1, status = 'published', display_number = $2,
             theme_tag = $3, theme_subtitle = $4, backfill = $5, fixture = false
         WHERE id = $6`,
        [promptIds, num, p.themeTag ?? null, p.themeSubtitle ?? null, backfill, puzzleId],
      );
      console.log(`Puzzle ${date} #${num} promoted from staged fixture to published${backfill ? " (archive-only backfill)" : ""}.`);
    } else {
      await pool.query(
        `UPDATE puzzles SET prompt_ids = $1, theme_tag = $2, theme_subtitle = $3, correction_note = $4, correction_date = $5
         WHERE id = $6 AND status = 'scheduled'`,
        [promptIds, p.themeTag ?? null, p.themeSubtitle ?? null, p.correctionNote ?? null, p.correctionDate ?? null, puzzleId],
      );
      console.log(`Puzzle ${date} updated while unpublished.`);
    }
    if (publish) {
      await pool.query(
        `UPDATE games SET launch_date = LEAST(COALESCE(launch_date, $1::date), $1::date) WHERE slug = 'rarity'`,
        [date],
      );
    }
  }
}

/** Commits 4/A9: the next free game-wide number, allocated inside the caller's
 *  insert transaction; the unique index makes any racing allocation retryable.
 *  Numbers count ALL published dailies (not just earlier dates) so out-of-order
 *  publication cannot collide or reuse a frozen number. */
async function nextDisplayNumber(db: Pool | PoolClient): Promise<number> {
  const r = await db.query<{ n: string }>(
    `SELECT COALESCE(max(display_number), 0) + 1 AS n FROM puzzles
     WHERE game_slug = 'rarity' AND status = 'published' AND display_number IS NOT NULL`,
  );
  return Number(r.rows[0]!.n);
}

/** Latest published date, used to flag archive-only backfills (A9). */
async function maxPublishedDate(db: Pool | PoolClient): Promise<string> {
  const r = await db.query<{ d: string | null }>(
    `SELECT max(utc_date)::text AS d FROM puzzles WHERE game_slug = 'rarity' AND status = 'published'`,
  );
  return r.rows[0]!.d ?? "0000-01-01";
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
