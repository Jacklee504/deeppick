/** Minimal internal analytics. Aggregate by date and game on read. */
import type { PoolClient } from "pg";
import { withClient } from "../db/client";

export async function recordEvent(
  c: PoolClient,
  gameSlug: string,
  utcDate: string,
  event: string,
  detail: Record<string, unknown> = {},
): Promise<void> {
  await c.query(
    `INSERT INTO analytics_events (game_slug, utc_date, event, detail) VALUES ($1, $2, $3, $4)`,
    [gameSlug, utcDate, event, JSON.stringify(detail)],
  );
}

export type AggregateRow = { gameSlug: string; date: string; event: string; count: number };

export async function aggregateEvents(gameSlug?: string): Promise<AggregateRow[]> {
  return withClient(async (c) => {
    const r = await c.query<{ game_slug: string; utc_date: string; event: string; count: string }>(
      `SELECT game_slug, utc_date::text AS utc_date, event, count(*)::text AS count
       FROM analytics_events WHERE ($1::text IS NULL OR game_slug = $1)
       GROUP BY game_slug, utc_date, event ORDER BY utc_date DESC, event`,
      [gameSlug ?? null],
    );
    return r.rows.map((r) => ({
      gameSlug: r.game_slug,
      date: r.utc_date,
      event: r.event,
      count: Number(r.count),
    }));
  });
}
