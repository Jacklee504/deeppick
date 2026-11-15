/**
 * Optional audience aggregates (handoff §Scoring "Optional audience aggregates
 * in version one when enough people play").
 *
 * - Data: terminal answers from completed ranked (daily) runs, counted once
 *   per guest attempt and ordinal (attempt_rounds is unique per attempt+ordinal,
 *   so each row counts exactly once).
 * - Denominator: accepted responses for that prompt in completed ranked runs.
 *   A player with a pass or miss is excluded (only outcome='correct' rows count).
 * - Wording: "X% of correct responses picked this."
 * - Thresholds: at least 50 accepted responses to the prompt AND at least 5
 *   picks of a specific answer before showing its percentage.
 * - Most-picked answer shown only when the same thresholds are met; ties
 *   resolved by canonical display name.
 * - No retroactive rescoring; unranked (archive) runs are excluded from the
 *   population. Observed pick rates are displayed distinctly from assigned
 *   points — this DTO never feeds scoring.
 */
import type { PoolClient } from "pg";

export const MIN_ACCEPTED_RESPONSES = 50;
export const MIN_PICKS_FOR_PERCENT = 5;

export type RoundAggregateDTO = {
  /** Number of accepted responses for this prompt in completed ranked runs. */
  denominator: number;
  /** Denominator >= 50: percentages may be shown for qualifying answers. */
  thresholdMet: boolean;
  /** The player's accepted answer, when it has >= 5 picks. */
  playerAnswerPercent?: number;
  /** Observed most-picked answer, only when thresholds are met. */
  mostPicked?: { canonical: string; percent: number };
};

type PickRow = {
  revision_id: string;
  answer_id: string;
  canonical_name: string;
  n: string;
};

export async function computeRoundAggregates(
  c: PoolClient,
  revisionIds: string[],
  playerAnswers?: Map<string, string>, // revisionId -> the player's accepted answer_id
): Promise<Map<string, RoundAggregateDTO>> {
  const out = new Map<string, RoundAggregateDTO>();
  if (revisionIds.length === 0) return out;

  const rows = await c.query<PickRow>(
    `SELECT ar.revision_id, ar.answer_id, pa.canonical_name, count(*)::text AS n
     FROM attempt_rounds ar
     JOIN attempts a ON a.id = ar.attempt_id
     JOIN prompt_answers pa ON pa.id = ar.answer_id
     WHERE ar.revision_id = ANY($1::uuid[])
       AND ar.outcome = 'correct'
       AND ar.answer_id IS NOT NULL
       AND a.mode = 'daily'
       AND a.state = 'completed'
     GROUP BY ar.revision_id, ar.answer_id, pa.canonical_name`,
    [revisionIds],
  );

  // Group picks by revision.
  const byRevision = new Map<string, PickRow[]>();
  for (const row of rows.rows) {
    const list = byRevision.get(row.revision_id) ?? [];
    list.push(row);
    byRevision.set(row.revision_id, list);
  }

  for (const [revisionId, picks] of byRevision) {
    // Denominator: count each accepted response row once (already distinct per
    // attempt+ordinal via the primary key).
    let denominator = 0;
    let top: PickRow | undefined;
    for (const p of picks) {
      denominator += Number(p.n);
      if (!top || Number(p.n) > Number(top.n) ||
          (Number(p.n) === Number(top.n) && p.canonical_name.localeCompare(top.canonical_name) < 0)) {
        top = p;
      }
    }
    const thresholdMet = denominator >= MIN_ACCEPTED_RESPONSES;
    const agg: RoundAggregateDTO = { denominator, thresholdMet };
    if (thresholdMet && top && Number(top.n) >= MIN_PICKS_FOR_PERCENT) {
      agg.mostPicked = {
        canonical: top.canonical_name,
        percent: Math.round((Number(top.n) / denominator) * 100),
      };
    }
    // The player's own accepted answer shows its percentage only when it has
    // enough picks of its own (per-answer threshold).
    if (thresholdMet) {
      const playerAnswerId = playerAnswers?.get(revisionId);
      const playerPicks = playerAnswerId
        ? picks.find((p) => p.answer_id === playerAnswerId)
        : undefined;
      if (playerPicks && Number(playerPicks.n) >= MIN_PICKS_FOR_PERCENT) {
        agg.playerAnswerPercent = Math.round((Number(playerPicks.n) / denominator) * 100);
      }
    }
    out.set(revisionId, agg);
  }
  return out;
}
