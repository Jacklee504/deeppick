/**
 * Puzzle release and content lookup. The server chooses the appropriate date
 * before relying on editorial metadata; future content never reaches the client.
 */
import { getClock, utcDate } from "@/domain/clock";
import { buildIndex, type LookupIndex } from "@/domain/matching";
import type { Tier } from "@/domain/scoring";
import { withClient } from "../db/client";

export type PuzzleRow = {
  id: string;
  gameSlug: string;
  utcDate: string;
  displayNumber: number;
  themeTag: string | null;
  themeSubtitle: string | null;
  contentRevision: number;
  rulesVersion: string;
  status: string;
  promptIds: string[];
  /** E12: dated editorial correction note shown on affected recaps. */
  correctionNote?: string | null;
  correctionDate?: string | null;
};

export type RevisionRow = {
  id: string;
  promptId: string;
  category: string;
  promptText: string;
  scopeNote: string;
  media: Record<string, unknown> | null;
};

export type AnswerRow = {
  id: string;
  entityId: string;
  canonicalName: string;
  tier: Tier;
  explanation: string | null;
  aliases: string[];
};

export async function getGame(slug: string) {
  return withClient(async (c) => {
    const r = await c.query<{
      slug: string;
      display_name: string;
      launch_date: string | null;
      disabled: boolean;
      copy: Record<string, string>;
    }>("SELECT slug, display_name, launch_date, disabled, copy FROM games WHERE slug = $1", [slug]);
    return r.rows[0] ?? null;
  });
}

export async function listGames() {
  return withClient(async (c) =>
    c.query<{ slug: string; display_name: string; launch_date: string | null; disabled: boolean }>(
      "SELECT slug, display_name, launch_date, disabled FROM games ORDER BY slug",
    ).then((r) => r.rows),
  );
}

/** Published puzzle for `date`, or the current daily when date is null. */
export async function getPublishedPuzzle(gameSlug: string, date?: string): Promise<PuzzleRow | null> {
  const target = date ?? utcDate(getClock()());
  return withClient(async (c) => {
    const r = await c.query<DbPuzzle>(
      `SELECT id, game_slug, utc_date::text AS utc_date, display_number, theme_tag, theme_subtitle,
              content_revision, rules_version, status, prompt_ids
       FROM puzzles WHERE game_slug = $1 AND utc_date = $2 AND status = 'published'`,
      [gameSlug, target],
    );
    return r.rows[0] ? fromDb(r.rows[0]) : null;
  });
}

type DbPuzzle = {
  id: string;
  game_slug: string;
  utc_date: string;
  display_number: number;
  theme_tag: string | null;
  theme_subtitle: string | null;
  content_revision: number;
  rules_version: string;
  status: string;
  prompt_ids: string[];
};

function fromDb(p: DbPuzzle): PuzzleRow {
  return {
    id: p.id,
    gameSlug: p.game_slug,
    utcDate: p.utc_date,
    displayNumber: p.display_number,
    themeTag: p.theme_tag,
    themeSubtitle: p.theme_subtitle,
    contentRevision: p.content_revision,
    rulesVersion: p.rules_version,
    status: p.status,
    promptIds: p.prompt_ids,
  };
}

export type ArchiveEntry = {
  utcDate: string;
  displayNumber: number;
  themeTag: string | null;
  guestState: "none" | "completed" | "active" | "expired" | "other";
  guestMode: "daily" | "archive" | null;
  /** The viewer's own total — only for their completed attempts (E4). */
  guestTotal: number | null;
};

/** Released dates strictly before today, with the guest's own status. */
export async function listArchiveIndex(gameSlug: string, guestId?: string): Promise<ArchiveEntry[]> {
  const today = utcDate(getClock()());
  return withClient(async (c) => {
    const r = await c.query<{
      utc_date: string;
      display_number: number;
      theme_tag: string | null;
      attempt_state: string | null;
      attempt_mode: string | null;
      attempt_score: number | null;
    }>(
      `SELECT p.utc_date::text AS utc_date, p.display_number, p.theme_tag,
              a.state AS attempt_state, a.mode AS attempt_mode, a.score AS attempt_score
       FROM puzzles p
       LEFT JOIN attempts a
         ON a.puzzle_id = p.id AND $2::uuid IS NOT NULL AND a.guest_id = $2
       WHERE p.game_slug = $1 AND p.status = 'published' AND p.utc_date < $3
       ORDER BY p.utc_date DESC, (a.state = 'completed') DESC, (a.mode = 'daily') DESC, a.started_at DESC`,
      [gameSlug, guestId ?? null, today],
    );
    const seen = new Map<string, ArchiveEntry>();
    for (const row of r.rows) {
      const existing = seen.get(row.utc_date);
      if (existing && existing.guestState === "completed") continue;
      const guestState: ArchiveEntry["guestState"] =
        row.attempt_state === "completed"
          ? "completed"
          : row.attempt_state === "active"
            ? "active"
            : row.attempt_state === "incomplete" || row.attempt_state === "expired"
              ? "expired"
              : row.attempt_state
                ? "other"
                : "none";
      seen.set(row.utc_date, {
        utcDate: row.utc_date,
        displayNumber: row.display_number,
        themeTag: row.theme_tag,
        guestState,
        guestMode: (row.attempt_mode as ArchiveEntry["guestMode"]) ?? null,
        // Own total only for the viewer's completed ranked daily (E4); archive
        // replays are unranked so their scores are not displayed.
        guestTotal:
          row.attempt_state === "completed" && row.attempt_mode === "daily"
            ? row.attempt_score
            : null,
      });
    }
    return [...seen.values()];
  });
}

/** Full revision + answer bank for server-side matching only. */
export async function loadRevision(revisionId: string): Promise<{
  revision: RevisionRow;
  answers: AnswerRow[];
  index: LookupIndex;
} | null> {
  return withClient(async (c) => {
    const rev = await c.query<DbRevision>(
      `SELECT id, prompt_id, category, prompt_text, scope_note, media
       FROM prompt_revisions WHERE id = $1`,
      [revisionId],
    );
    if (!rev.rows[0]) return null;
    const ans = await c.query<DbAnswer>(
      `SELECT id, entity_id, canonical_name, tier, explanation FROM prompt_answers WHERE revision_id = $1`,
      [revisionId],
    );
    const aliasRows = await c.query<{ answer_id: string; alias: string }>(
      `SELECT aa.answer_id, aa.alias FROM prompt_answer_aliases aa
       JOIN prompt_answers a ON a.id = aa.answer_id WHERE a.revision_id = $1`,
      [revisionId],
    );
    const answers: AnswerRow[] = ans.rows.map((a) => ({
      id: a.id,
      entityId: a.entity_id,
      canonicalName: a.canonical_name,
      tier: a.tier as Tier,
      explanation: a.explanation,
      aliases: aliasRows.rows.filter((al) => al.answer_id === a.id).map((al) => al.alias),
    }));
    const index = buildIndex(
      answers.map((a) => ({ entityId: a.entityId, canonicalName: a.canonicalName, aliases: a.aliases })),
    );
    const row = rev.rows[0]!;
    return {
      revision: {
        id: row.id,
        promptId: row.prompt_id,
        category: row.category,
        promptText: row.prompt_text,
        scopeNote: row.scope_note,
        media: row.media ?? null,
      },
      answers,
      index,
    };
  });
}

type DbRevision = {
  id: string;
  prompt_id: string;
  category: string;
  prompt_text: string;
  scope_note: string;
  media: Record<string, unknown> | null;
};
type DbAnswer = {
  id: string;
  entity_id: string;
  canonical_name: string;
  tier: string;
  explanation: string | null;
};

/** Editor-selected example for a miss reveal: the accessible common answer. */
export function pickCommonExample(answers: AnswerRow[]): string | null {
  const common = answers.find((a) => a.tier === "common");
  return common?.canonicalName ?? answers[0]?.canonicalName ?? null;
}

/** A distinct deep cut for recap review when available. */
export function pickDeepCutExample(answers: AnswerRow[], excludeEntityId?: string): string | null {
  const order: Tier[] = ["top_find", "deep_cut", "rare", "uncommon"];
  for (const tier of order) {
    const hit = answers.find((a) => a.tier === tier && a.entityId !== excludeEntityId);
    if (hit) return hit.canonicalName;
  }
  return null;
}
