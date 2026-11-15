/** Operations CLI: anonymous analytics + attempt funnels, read-only
 *  (QUESTIONS.md E.27 read side). Never prints guest IDs or raw entries.
 *
 *  Usage: tsx scripts/analytics.ts [events|rate|attempts|all] [days]
 */
import { stopDb } from "../src/server/db/client";

async function main() {
  const cmd = process.argv[2] ?? "all";
  const days = Math.max(1, Math.min(365, Number(process.argv[3] ?? 30)));
  const { withClient } = await import("../src/server/db/client");

  await withClient(async (c) => {
    if (cmd === "events" || cmd === "all") {
      const r = await c.query<{ utc_date: string; event: string; game_slug: string; count: string }>(
        `SELECT utc_date::text AS utc_date, event, game_slug, count(*)::text AS count
         FROM analytics_events
         WHERE utc_date > current_date - $1::int
         GROUP BY utc_date, event, game_slug
         ORDER BY utc_date DESC, event`,
        [days],
      );
      console.log(`== analytics events (last ${days}d) ==`);
      for (const row of r.rows) console.log(`${row.utc_date}  ${row.game_slug.padEnd(8)} ${row.event.padEnd(22)} ${row.count}`);
      if (!r.rows.length) console.log("(none)");
    }

    if (cmd === "rate" || cmd === "all") {
      const r = await c.query<{ utc_date: string; scope: string; path: string; count: string }>(
        `SELECT utc_date::text AS utc_date,
                detail->>'scope' AS scope,
                detail->>'path'  AS path,
                count(*)::text   AS count
         FROM analytics_events
         WHERE event = 'rate_limited' AND utc_date > current_date - $1::int
         GROUP BY utc_date, scope, path
         ORDER BY utc_date DESC, count DESC`,
        [days],
      );
      console.log(`\n== rate-limited (last ${days}d) ==`);
      for (const row of r.rows) console.log(`${row.utc_date}  ${(row.scope ?? "?").padEnd(6)} ${row.path ?? "?"}  ${row.count}`);
      if (!r.rows.length) console.log("(none)");
    }

    if (cmd === "attempts" || cmd === "all") {
      const r = await c.query<{ utc_date: string; mode: string; game_slug: string; started: string; completed: string; expired: string; avg_score: string | null }>(
        `SELECT p.utc_date::text AS utc_date, a.mode, g.slug AS game_slug,
                count(*)::text AS started,
                count(*) FILTER (WHERE a.state = 'completed')::text AS completed,
                count(*) FILTER (WHERE a.state = 'expired')::text AS expired,
                round(avg(a.score) FILTER (WHERE a.state = 'completed'))::text AS avg_score
         FROM attempts a
         JOIN puzzles p ON p.id = a.puzzle_id
         JOIN games g ON g.slug = p.game_slug
         WHERE p.utc_date > current_date - $1::int
         GROUP BY p.utc_date, a.mode, g.slug
         ORDER BY p.utc_date DESC, a.mode`,
        [days],
      );
      console.log(`\n== attempts (last ${days}d) ==`);
      console.log("date        mode      game     started  completed  expired  avg score");
      for (const row of r.rows) {
        console.log(
          `${row.utc_date}  ${row.mode.padEnd(10)} ${(row.game_slug ?? "").padEnd(9)}` +
            `${row.started.padStart(7)}  ${row.completed.padStart(9)}  ${row.expired.padStart(7)}  ${row.avg_score ?? "—"}`,
        );
      }
      if (!r.rows.length) console.log("(none)");
    }
  });

  await stopDb();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
