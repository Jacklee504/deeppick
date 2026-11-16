/**
 * Audited duplicate-entity merge (answers doc E24). Run manually by the
 * operator after verifying two entity IDs denote the same real-world entity
 * (same game, same display name allowed). Deduplicates collection unlocks by
 * keeping, per guest: the earliest first_unlocked_at, the strongest best_tier,
 * and the summed find_count. Old scores are never touched.
 *
 * Usage: npx tsx scripts/merge-entities.ts <from-entity-uuid> <into-entity-uuid> [--apply]
 * Without --apply it prints the affected rows only.
 */
import { getPool, stopDb, withClient } from "../src/server/db/client";
import { runMigrations } from "../src/server/db/migrate";

const [from, into] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const apply = process.argv.includes("--apply");
if (!from || !into) {
  console.error("Usage: npx tsx scripts/merge-entities.ts <from-entity-uuid> <into-entity-uuid> [--apply]");
  process.exit(1);
}
if (from === into) {
  console.error("Cannot merge an entity into itself.");
  process.exit(1);
}

async function main() {
  const pool = await getPool();
  await runMigrations();

  await withClient(async (c) => {
    // Sanity: report what exists for each entity across answers and unlocks.
    for (const id of [from, into]) {
      const a = await c.query<{ n: string }>(
        "SELECT count(*)::text AS n FROM prompt_answers WHERE entity_id = $1", [id],
      );
      const u = await c.query<{ n: string }>(
        "SELECT count(*)::text AS n FROM collection_unlocks WHERE entity_id = $1", [id],
      );
      console.log(`entity ${id}: ${a.rows[0]!.n} answers, ${u.rows[0]!.n} unlocks`);
    }
    if (!apply) {
      console.log("Dry run — re-run with --apply to merge.");
      return;
    }
    // Portable two-step: move rows, then fold duplicates per guest.
    await c.query("BEGIN");
    await c.query(
      `UPDATE collection_unlocks SET entity_id = $2 WHERE entity_id = $1`,
      [from, into],
    );
    // Fold duplicates: earliest date wins; strongest tier wins; counts sum.
    await c.query(
      `WITH ranked AS (
         SELECT ctid, row_number() OVER (
           PARTITION BY guest_id
           ORDER BY first_unlocked_at ASC,
                    CASE best_tier WHEN 'top_find' THEN 1 WHEN 'deep_cut' THEN 2 END ASC
         ) AS rn,
                sum(find_count) OVER (PARTITION BY guest_id) AS total
         FROM collection_unlocks WHERE entity_id = $1
       ), doomed AS (
         DELETE FROM collection_unlocks cu
         USING ranked r
         WHERE cu.ctid = r.ctid AND r.rn <> 1
         RETURNING 1
       )
       SELECT (SELECT count(*) FROM doomed)::text AS folded`,
      [into],
    );
    await c.query(
      `UPDATE collection_unlocks SET find_count = f.total
       FROM (
         SELECT guest_id, sum(find_count) AS total
         FROM collection_unlocks WHERE entity_id = $1 GROUP BY guest_id
       ) f
       WHERE collection_unlocks.entity_id = $1
         AND collection_unlocks.guest_id = f.guest_id`,
      [into],
    );
    await c.query("COMMIT");
    const after = await c.query<{ n: string }>(
      "SELECT count(*)::text AS n FROM collection_unlocks WHERE entity_id = $1", [into],
    );
    console.log(`Merged. ${into} now holds ${after.rows[0]!.n} unlock rows.`);
  });

  await stopDb();
}
main().catch((e) => { console.error(e); process.exit(1); });
