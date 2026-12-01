/**
 * Stats dashboard aggregates for Deep Pick+ (freemium, round 10). Ranked
 * daily attempts only — archive practice never feeds the ranked statistics
 * (same rule as recaps). Read-only; safe to call without an entitlement
 * check here because the route gates access.
 */
import type { PoolClient } from "pg";
import { addDays, getClock, utcDate } from "@/domain/clock";
import { tierStrength, type Tier } from "@/domain/scoring";
import { withClient } from "../db/client";
import { computeStreaks } from "./attempts";

export type StatsSummary = {
  dailyCompleted: number;
  totalPoints: number;
  bestDay: { date: string; score: number } | null;
  average: number;
  roundsPlayed: number;
  correctRounds: number;
  tiers: Record<string, number>;
  recent: { date: string; score: number; displayNumber: number | null }[];
  currentStreak: number;
  bestStreak: number;
};

export async function statsSummary(guestId: string, gameSlug: string): Promise<StatsSummary> {
  return withClient(async (c: PoolClient) => {
    const daily = await c.query<{
      n: string;
      total: string;
      best_score: string | null;
      best_date: string | null;
    }>(
      `SELECT count(*) AS n, COALESCE(sum(a.score), 0) AS total,
              max(a.score) AS best_score,
              (array_agg(p.utc_date::text ORDER BY a.score DESC, p.utc_date DESC))[1] AS best_date
       FROM attempts a JOIN puzzles p ON p.id = a.puzzle_id
       WHERE a.guest_id = $1 AND a.mode = 'daily' AND a.state = 'completed'
         AND p.game_slug = $2 AND p.status = 'published'`,
      [guestId, gameSlug],
    );
    const rounds = await c.query<{ played: string; correct: string }>(
      `SELECT count(*) AS played,
              count(*) FILTER (WHERE r.outcome = 'correct') AS correct
       FROM attempt_rounds r
       JOIN attempts a ON a.id = r.attempt_id
       JOIN puzzles p ON p.id = a.puzzle_id
       WHERE a.guest_id = $1 AND a.mode = 'daily' AND a.state = 'completed'
         AND p.game_slug = $2 AND p.status = 'published'`,
      [guestId, gameSlug],
    );
    const tiers = await c.query<{ tier: string; n: string }>(
      `SELECT r.outcome_payload->'acceptedAnswer'->>'tier' AS tier, count(*) AS n
       FROM attempt_rounds r
       JOIN attempts a ON a.id = r.attempt_id
       JOIN puzzles p ON p.id = a.puzzle_id
       WHERE a.guest_id = $1 AND a.mode = 'daily' AND a.state = 'completed'
         AND p.game_slug = $2 AND p.status = 'published'
         AND r.outcome = 'correct' AND r.outcome_payload->'acceptedAnswer'->>'tier' IS NOT NULL
       GROUP BY 1`,
      [guestId, gameSlug],
    );
    const recent = await c.query<{ utc_date: string; score: number; display_number: number | null }>(
      `SELECT p.utc_date::text AS utc_date, a.score, p.display_number
       FROM attempts a JOIN puzzles p ON p.id = a.puzzle_id
       WHERE a.guest_id = $1 AND a.mode = 'daily' AND a.state = 'completed'
         AND p.game_slug = $2 AND p.status = 'published'
       ORDER BY p.utc_date DESC LIMIT 14`,
      [guestId, gameSlug],
    );
    const streaks = await computeStreaks(guestId, gameSlug, c);
    const d = daily.rows[0]!;
    const n = Number(d.n);
    const total = Number(d.total);
    return {
      dailyCompleted: n,
      totalPoints: total,
      bestDay:
        d.best_score !== null && d.best_date
          ? { date: d.best_date, score: Number(d.best_score) }
          : null,
      average: n > 0 ? Math.round(total / n) : 0,
      roundsPlayed: Number(rounds.rows[0]?.played ?? 0),
      correctRounds: Number(rounds.rows[0]?.correct ?? 0),
      tiers: Object.fromEntries(tiers.rows.map((r) => [r.tier, Number(r.n)])),
      recent: recent.rows.map((r) => ({ date: r.utc_date, score: r.score, displayNumber: r.display_number })),
      currentStreak: streaks.current,
      bestStreak: streaks.best,
    };
  });
}

export async function weeklyDigJournal(guestId: string, gameSlug: string) {
  const today = utcDate(getClock()());
  return withClient(async (c) => {
    const weekly = await c.query<{ id: string; utc_date: string; score: number; display_number: number | null }>(
      `SELECT a.id, p.utc_date::text AS utc_date, a.score, p.display_number
       FROM attempts a JOIN puzzles p ON p.id = a.puzzle_id
       WHERE a.guest_id = $1 AND a.mode = 'daily' AND a.state = 'completed'
         AND p.game_slug = $2 AND p.status = 'published' AND p.utc_date BETWEEN $3 AND $4
       ORDER BY p.utc_date DESC`,
      [guestId, gameSlug, addDays(today, -6), today],
    );
    const weeklyFinds = weekly.rows.length === 0
      ? []
      : (await c.query<{ attempt_id: string; canonical: string; tier: Tier; tier_label: string }>(
          `SELECT r.attempt_id,
                  r.outcome_payload->'acceptedAnswer'->>'canonical' AS canonical,
                  r.outcome_payload->'acceptedAnswer'->>'tier' AS tier,
                  r.outcome_payload->'acceptedAnswer'->>'tierLabel' AS tier_label
           FROM attempt_rounds r
           WHERE r.attempt_id = ANY($1::uuid[])
             AND r.outcome = 'correct'
             AND r.outcome_payload->'acceptedAnswer' IS NOT NULL
           ORDER BY r.attempt_id, r.ordinal`,
          [weekly.rows.map((row) => row.id)],
        )).rows;
    const rarestByAttempt = new Map<string, { canonical: string; tierLabel: string; strength: number }>();
    for (const find of weeklyFinds) {
      const strength = tierStrength(find.tier);
      const current = rarestByAttempt.get(find.attempt_id);
      if (!current || strength > current.strength) {
        rarestByAttempt.set(find.attempt_id, {
          canonical: find.canonical,
          tierLabel: find.tier_label,
          strength,
        });
      }
    }
    return weekly.rows.map((row) => {
      const rarest = rarestByAttempt.get(row.id);
      return {
        date: row.utc_date,
        score: row.score,
        displayNumber: row.display_number,
        rarest: rarest ? { canonical: rarest.canonical, tierLabel: rarest.tierLabel } : undefined,
      };
    });
  });
}
