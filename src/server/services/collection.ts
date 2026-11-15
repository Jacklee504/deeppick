/**
 * Persistent collection: Deep cut and Top find answers unlocked in completed
 * runs, recorded atomically on completion, keyed by guest and stable entity ID.
 */
import crypto from "node:crypto";
import { tierStrength, type Tier } from "@/domain/scoring";
import { getClock } from "@/domain/clock";
import type { PoolClient } from "pg";

export async function unlockOnCompletion(
  c: PoolClient,
  guestId: string,
  attemptId: string,
  puzzle: { utcDate: string; gameSlug: string; themeTag: string | null },
): Promise<void> {
  const rounds = await c.query<{
    revision_id: string;
    outcome_payload: {
      acceptedAnswer?: { canonical: string; tier: Tier; tierLabel: string; explanation?: string };
    } | null;
  }>(
    `SELECT revision_id, outcome_payload FROM attempt_rounds
     WHERE attempt_id = $1 AND outcome = 'correct'`,
    [attemptId],
  );
  for (const r of rounds.rows) {
    const a = r.outcome_payload?.acceptedAnswer;
    if (!a || (a.tier !== "deep_cut" && a.tier !== "top_find")) continue;
    const rev = await c.query<{ prompt_text: string; category: string }>(
      "SELECT prompt_text, category FROM prompt_revisions WHERE id = $1",
      [r.revision_id],
    );
    const entityId = await entityIdFor(c, r.revision_id, a.canonical);
    if (!entityId) continue;
    const existing = await c.query<{
      best_tier: Tier;
      find_count: number;
      first_unlocked_at: Date;
    }>(
      `SELECT best_tier, find_count, first_unlocked_at FROM collection_unlocks
       WHERE guest_id = $1 AND entity_id = $2 FOR UPDATE`,
      [guestId, entityId],
    );
    if (!existing.rows[0]) {
      await c.query(
        `INSERT INTO collection_unlocks
         (guest_id, entity_id, first_unlocked_at, best_tier, find_count,
          source_attempt_id, source_revision_id, source_canonical, source_prompt, source_fact)
         VALUES ($1, $2, $3, $4, 1, $5, $6, $7, $8, $9)`,
        [
          guestId,
          entityId,
          getClock()(),
          a.tier,
          attemptId,
          r.revision_id,
          a.canonical,
          rev.rows[0]!.prompt_text,
          a.explanation ?? null,
        ],
      );
    } else {
      const prev = existing.rows[0]!;
      // A repeated entity adds to its find count at most once per completed prompt.
      const stronger = tierStrength(a.tier) > tierStrength(prev.best_tier);
      if (stronger) {
        await c.query(
          `UPDATE collection_unlocks SET best_tier = $1, find_count = find_count + 1,
             source_attempt_id = $2, source_revision_id = $3, source_canonical = $4,
             source_prompt = $5, source_fact = $6
           WHERE guest_id = $7 AND entity_id = $8`,
          [a.tier, attemptId, r.revision_id, a.canonical, rev.rows[0]!.prompt_text, a.explanation ?? null, guestId, entityId],
        );
      } else {
        await c.query(
          `UPDATE collection_unlocks SET find_count = find_count + 1
           WHERE guest_id = $1 AND entity_id = $2`,
          [guestId, entityId],
        );
      }
    }
  }
  void crypto;
  void puzzle;
}

/** Map (revision, canonical display name) to the stable entity ID. */
async function entityIdFor(c: PoolClient, revisionId: string, canonical: string): Promise<string | null> {
  const r = await c.query<{ entity_id: string }>(
    "SELECT entity_id FROM prompt_answers WHERE revision_id = $1 AND canonical_name = $2",
    [revisionId, canonical],
  );
  return r.rows[0]?.entity_id ?? null;
}

export type CollectionItem = {
  entityKey: string;
  canonical: string;
  tier: Tier;
  tierLabel: string;
  category: string;
  findCount: number;
  firstUnlockedAt: string;
  sourcePrompt: string;
  sourceFact?: string;
};

export async function listCollection(guestId: string): Promise<CollectionItem[]> {
  const { withClient } = await import("../db/client");
  const { TIER_LABELS } = await import("@/domain/scoring");
  const rows = await withClient(async (c) =>
    c.query<{
      entity_id: string;
      canonical_name: string;
      best_tier: Tier;
      find_count: number;
      first_unlocked_at: Date;
      source_prompt: string;
      source_fact: string | null;
      source_canonical: string;
      category: string;
      revision_id: string;
    }>(
      `SELECT u.entity_id, u.best_tier, u.find_count, u.first_unlocked_at, u.source_prompt,
              u.source_fact, u.source_canonical, u.source_revision_id,
              COALESCE(r.category, 'Unknown') AS category
       FROM collection_unlocks u
       LEFT JOIN prompt_revisions r ON r.id = u.source_revision_id
       WHERE u.guest_id = $1
       ORDER BY u.first_unlocked_at DESC`,
      [guestId],
    ),
  );
  return rows.rows.map((r) => ({
    entityKey: r.entity_id,
    canonical: r.source_canonical,
    tier: r.best_tier,
    tierLabel: TIER_LABELS[r.best_tier],
    category: r.category,
    findCount: r.find_count,
    firstUnlockedAt: r.first_unlocked_at.toISOString(),
    sourcePrompt: r.source_prompt,
    sourceFact: r.source_fact ?? undefined,
  }));
}
