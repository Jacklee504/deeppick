/**
 * Scheduled maintenance (E23, E34, E51). Run daily (host cron / scheduled
 * function at deploy time; documented in README).
 *
 *  - Roll up granular analytics events into analytics_daily_rollups (detail
 *    keys only — never report free text; E34).
 *  - Purge granular events older than 90 days (rollups keep 12 months).
 *  - Purge rollups older than 12 months.
 *  - Purge guest-linked records for guests inactive > 12 months (E34),
 *    subject to owner review before production use.
 *  - Report the D7 return benchmark (E51) over the recent window.
 *
 * Usage: npx tsx scripts/maintenance.ts [--dry-run]
 */
import { getPool, stopDb, withClient } from "../src/server/db/client";
import { runMigrations } from "../src/server/db/migrate";

const dry = process.argv.includes("--dry-run");

async function main() {
  const pool = await getPool();
  await runMigrations();

  await withClient(async (c) => {
    // 1. Roll up yesterday's (and any unrolled) granular events by date/event,
    //    using only scope-like detail keys, never free text (E34).
    if (!dry) {
      await c.query(`
        INSERT INTO analytics_daily_rollups (game_slug, utc_date, event, detail_key, count)
        SELECT game_slug, utc_date, event,
               COALESCE(detail->>'scope', detail->>'mode', detail->>'path', '') AS detail_key,
               count(*)::bigint
        FROM analytics_events
        WHERE NOT EXISTS (
          SELECT 1 FROM analytics_daily_rollups r
          WHERE r.game_slug = analytics_events.game_slug
            AND r.utc_date = analytics_events.utc_date
            AND r.event = analytics_events.event
        )
        GROUP BY game_slug, utc_date, event, detail_key
        ON CONFLICT (game_slug, utc_date, event, detail_key)
        DO UPDATE SET count = analytics_daily_rollups.count + EXCLUDED.count`);
    }
    const rolled = await c.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM analytics_daily_rollups`,
    );

    // 2. Purge granular events older than 90 days (E23).
    let purgedEvents = 0;
    if (!dry) {
      const r = await c.query<{ n: string }>(
        `WITH gone AS (
           DELETE FROM analytics_events WHERE utc_date < current_date - 90 RETURNING 1
         ) SELECT count(*)::text AS n FROM gone`,
      );
      purgedEvents = Number(r.rows[0]!.n);
    }

    // 3. Purge rollups older than 12 months (E23).
    let purgedRollups = 0;
    if (!dry) {
      const r = await c.query<{ n: string }>(
        `WITH gone AS (
           DELETE FROM analytics_daily_rollups WHERE utc_date < current_date - 365 RETURNING 1
         ) SELECT count(*)::text AS n FROM gone`,
      );
      purgedRollups = Number(r.rows[0]!.n);
    }

    // 4. Purge guests inactive > 12 months (E34; owner review before production).
    let purgedGuests = 0;
    if (!dry) {
      const r = await c.query<{ n: string }>(
        `WITH stale AS (
           SELECT id FROM guests
           WHERE NOT EXISTS (
             SELECT 1 FROM attempts a WHERE a.guest_id = guests.id
               AND a.started_at > now() - interval '12 months'
           )
           AND created_at < now() - interval '12 months'
         ), del_shares AS (
           DELETE FROM share_results s USING stale, attempts a
             WHERE s.attempt_id = a.id AND a.guest_id = stale.id RETURNING 1
         ), del_unlocks AS (
           DELETE FROM collection_unlocks u USING stale WHERE u.guest_id = stale.id RETURNING 1
         ), del_attempts AS (
           DELETE FROM attempts a USING stale WHERE a.guest_id = stale.id RETURNING 1
         ), del_guests AS (
           DELETE FROM guests g USING stale WHERE g.id = stale.id RETURNING 1
         )
         SELECT (SELECT count(*) FROM del_guests)::text AS n`,
      );
      purgedGuests = Number(r.rows[0]!.n);
    }

    // 5. D7 return benchmark (E51): of guests whose first completed daily was
    //    exactly 7 days ago, how many completed another daily since?
    const d7 = await c.query<{ cohort: string; returned: string }>(`
      WITH firsts AS (
        SELECT a.guest_id, min(p.utc_date) AS first_date
        FROM attempts a
        JOIN puzzles p ON p.id = a.puzzle_id
        WHERE a.state = 'completed' AND a.mode = 'daily'
        GROUP BY a.guest_id
      )
      SELECT count(*)::text AS cohort,
             count(*) FILTER (
               WHERE EXISTS (
                 SELECT 1 FROM attempts a2
                 JOIN puzzles p2 ON p2.id = a2.puzzle_id
                 WHERE a2.guest_id = firsts.guest_id AND a2.state = 'completed'
                   AND a2.mode = 'daily' AND p2.utc_date = firsts.first_date + 7
               )
             )::text AS returned
      FROM firsts WHERE first_date = current_date - 7`);
    const cohort = Number(d7.rows[0]?.cohort ?? 0);
    const returned = Number(d7.rows[0]?.returned ?? 0);

    console.log(`Maintenance ${dry ? "(dry run)" : "done"}:`);
    console.log(`  rollup rows total: ${rolled.rows[0]!.n}`);
    console.log(`  granular events purged (>90d): ${purgedEvents}`);
    console.log(`  rollups purged (>12mo): ${purgedRollups}`);
    console.log(`  inactive guests purged (>12mo): ${purgedGuests}`);
    console.log(`  D7 return (E51): ${returned}/${cohort}${cohort >= 100 ? "" : " — benchmark advisory only until cohort >= 100"}`);
  });

  await stopDb();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
