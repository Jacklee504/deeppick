/**
 * Optional audience aggregates (handoff §Scoring "Optional audience aggregates
 * in version one when enough people play").
 *
 * - Population: terminal answers from completed ranked (daily) runs **for the
 *   same puzzle and round**. Prompt revisions may be reused on more than one
 *   date, so a revision-only count would mix other days into "this dig".
 *   Each attempt_rounds row is unique per attempt+ordinal, so it counts once.
 * - Denominator: accepted responses for that puzzle round in completed ranked
 *   runs. A player with a pass or miss is excluded (only outcome='correct'
 *   rows count).
 * - Aliases: a submitted alias resolves to the accepted canonical answer and
 *   is counted under that answer.
 * - Wording: "X% of correct responses picked this."
 * - Thresholds: at least 50 accepted responses to the puzzle round AND at
 *   least 5 picks of a specific answer before showing its percentage. Raw
 *   counts remain available below those thresholds.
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
  /** Number of accepted responses for this puzzle round in completed ranked runs. */
  denominator: number;
  /** Denominator >= 50: percentages may be shown for qualifying answers. */
  thresholdMet: boolean;
  /** The player's accepted-answer rate, when its count reaches 5 picks. */
  playerAnswerPercent?: number;
  /** Ranked Daily Dig finds for the player's accepted answer, including the
   * player's own completed find. Counts are useful at any sample size; only
   * percentages need a public threshold. */
  playerAnswerCount?: number;
  /** Observed most-picked answer, only when thresholds are met. */
  mostPicked?: { canonical: string; percent: number };
};

type PickRow = {
  ordinal: number;
  answer_id: string;
  canonical_name: string;
  n: string;
};

export type AggregateRoundScope = {
  ordinal: number;
  revisionId: string;
  /** The player's accepted answer_id for this round, when correct. */
  answerId?: string;
};

export async function computeRoundAggregates(
  c: PoolClient,
  puzzleId: string,
  rounds: AggregateRoundScope[],
): Promise<Map<number, RoundAggregateDTO>> {
  const out = new Map<number, RoundAggregateDTO>();
  if (rounds.length === 0) return out;

  // Scope by (revision, ordinal) inside this puzzle. The revision is included
  // so a future schedule that reuses a prompt in two slots can never merge
  // two different rounds of the same dig.
  const rows = await c.query<PickRow>(
    `SELECT ar.ordinal, ar.answer_id, pa.canonical_name, count(*)::text AS n
     FROM attempt_rounds ar
     JOIN attempts a ON a.id = ar.attempt_id
     JOIN prompt_answers pa ON pa.id = ar.answer_id
     WHERE a.puzzle_id = $1
       AND (ar.revision_id, ar.ordinal) IN (
         SELECT scope.revision_id, scope.ordinal
         FROM unnest($2::uuid[], $3::int[]) AS scope(revision_id, ordinal)
       )
       AND ar.outcome = 'correct'
       AND ar.answer_id IS NOT NULL
       AND a.mode = 'daily'
       AND a.state = 'completed'
     GROUP BY ar.ordinal, ar.answer_id, pa.canonical_name`,
    [puzzleId, rounds.map((r) => r.revisionId), rounds.map((r) => r.ordinal)],
  );

  // Group picks by round ordinal (the same puzzle always uses one revision
  // per ordinal).
  const byOrdinal = new Map<number, PickRow[]>();
  for (const row of rows.rows) {
    const list = byOrdinal.get(row.ordinal) ?? [];
    list.push(row);
    byOrdinal.set(row.ordinal, list);
  }

  const playerAnswerByOrdinal = new Map<number, string>();
  for (const round of rounds) {
    if (round.answerId) playerAnswerByOrdinal.set(round.ordinal, round.answerId);
  }

  for (const [ordinal, picks] of byOrdinal) {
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
    // enough picks of its own (per-answer threshold). The raw count includes
    // the player's own completed find; the recap says so.
    const playerAnswerId = playerAnswerByOrdinal.get(ordinal);
    const playerPicks = playerAnswerId
      ? picks.find((p) => p.answer_id === playerAnswerId)
      : undefined;
    if (playerPicks) agg.playerAnswerCount = Number(playerPicks.n);
    if (thresholdMet && playerPicks && Number(playerPicks.n) >= MIN_PICKS_FOR_PERCENT) {
      agg.playerAnswerPercent = Math.round((Number(playerPicks.n) / denominator) * 100);
    }
    out.set(ordinal, agg);
  }
  return out;
}

/**
 * How many *other* completed ranked digs found this answer on this puzzle
 * round. This is the round-reveal counterpart to computeRoundAggregates and
 * deliberately uses the same population (same puzzle + round, complete ranked
 * attempts, correct canonical answer).
 */
export async function countOtherFindsForRound(
  c: PoolClient,
  args: { puzzleId: string; attemptId: string; ordinal: number; answerId: string },
): Promise<number> {
  const { rows } = await c.query<{ count: string }>(
    `SELECT count(*)::text AS count
     FROM attempts a JOIN attempt_rounds r ON r.attempt_id = a.id
     WHERE a.puzzle_id = $1 AND a.id <> $2 AND a.mode = 'daily' AND a.state = 'completed'
       AND r.ordinal = $3 AND r.answer_id = $4 AND r.outcome = 'correct'`,
    [args.puzzleId, args.attemptId, args.ordinal, args.answerId],
  );
  return Number(rows[0]?.count ?? 0);
}
