/**
 * Dedicated release command (answers-doc commitment 2, E38).
 *
 * Production publishing is explicit: approved content only, by explicit UTC
 * date, dry-run validation first, atomic publication, then a status-endpoint
 * verification. This command rejects TODAY, demo/fixture files and implicit
 * publication. The general importer never runs against production demo files.
 *
 * Usage:
 *   npx tsx scripts/release.ts <content.json>            # dry-run validation
 *   npx tsx scripts/release.ts <content.json> --publish  # publish approved content
 *   npx tsx scripts/release.ts <content.json> --date=2026-11-20 --publish
 */
import fs from "node:fs";
import path from "node:path";
import { getPool, stopDb, withClient } from "../src/server/db/client";
import { runMigrations } from "../src/server/db/migrate";
import { utcDate } from "../src/domain/clock";
import type { Pool } from "pg";

export type ContentFile = {
  _meta: {
    name: string;
    live?: boolean;
    approvedBy?: string;
    approvedAt?: string;
    notes?: string;
  };
  puzzles: { utcDate: string; prompts: unknown[]; themeTag?: string | null }[];
};

function fail(msg: string): never {
  console.error(`RELEASE REFUSED: ${msg}`);
  process.exit(1);
}

/** Release gates (E38), exported for tests: demo/fixture content, missing
 *  approval, TODAY, malformed or past dates, and duplicate dates are refused. */
export function checkRelease(
  raw: ContentFile,
  today: string,
): { ok: true; dates: string[] } | { ok: false; refusal: string } {
  if (!raw._meta.approvedBy) {
    return { ok: false, refusal: `"${raw._meta.name}" records no approval. Add _meta.approvedBy (and approvedAt) after the editor signs off.` };
  }
  if (/demo|fixture|test/i.test(raw._meta.name)) {
    return { ok: false, refusal: `"${raw._meta.name}" looks like demo/fixture content. Production releases take approved content files only.` };
  }
  const dates: string[] = [];
  for (const p of raw.puzzles) {
    const d = p.utcDate;
    if (d === "TODAY") return { ok: false, refusal: `TODAY is not accepted by the release command. Give every puzzle an explicit UTC date.` };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { ok: false, refusal: `Invalid date "${d}" — expected YYYY-MM-DD.` };
    if (d < today) return { ok: false, refusal: `Release date ${d} is in the past; publishing old dates requires editorial intervention, not this command.` };
    dates.push(d);
  }
  if (raw.puzzles.length === 0) return { ok: false, refusal: "No puzzles in the file." };
  if (dates.some((d, i) => dates.indexOf(d) !== i)) return { ok: false, refusal: "Duplicate release dates in the file." };
  return { ok: true, dates };
}

async function main() {
  const args = process.argv.slice(2);
  const fileArg = args.find((a) => !a.startsWith("--"));
  if (!fileArg) {
    console.error("Usage: npx tsx scripts/release.ts <content.json> [--publish] [--date=YYYY-MM-DD]");
    process.exit(1);
  }
  const publish = args.includes("--publish");
  const dateOverride = args.find((a) => a.startsWith("--date="))?.slice(7);

  const filePath = path.resolve(process.cwd(), fileArg);
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as ContentFile;

  // -- Gates 1+2: approved content only, explicit dates. ------------------------
  const today = utcDate(new Date());
  const checked = checkRelease({ ...raw, puzzles: raw.puzzles.map((p) => ({ ...p, utcDate: dateOverride ?? p.utcDate })) }, today);
  if (!checked.ok) fail(checked.refusal);
  const dates = checked.dates;

  // -- Gate 3: every puzzle must already be staged by the importer. -----------
  const pool = await getPool();
  await runMigrations();
  const report: string[] = [];
  for (const d of dates) {
    const r = await pool.query<{ id: string; status: string; display_number: number | null }>(
      `SELECT id, status, display_number FROM puzzles WHERE game_slug = 'rarity' AND utc_date = $1`,
      [d],
    );
    if (!r.rows[0]) {
      fail(`Puzzle ${d} is not staged. Run the importer first (npm run import -- ${fileArg}) — staging carries no number and publishes nothing.`);
    }
    const row = r.rows[0]!;
    if (row.status === "published") {
      report.push(`${d}: already published as #${row.display_number} — frozen, skipped.`);
    } else {
      report.push(`${d}: staged → will publish.`);
    }
  }

  console.log(`Release plan for "${raw._meta.name}" (approved by ${raw._meta.approvedBy} at ${raw._meta.approvedAt ?? "unknown"}):`);
  for (const line of report) console.log(`  ${line}`);
  if (!publish) {
    console.log("Dry run only. Re-run with --publish to release.");
    await stopDb();
    return;
  }

  // -- Publish: atomic per puzzle; number allocated once, backed by the unique
  //    index; status verified afterwards. -------------------------------------
  for (const d of dates) {
    await withClient(async (c) => {
      const r = await c.query<{ id: string; status: string }>(
        `SELECT id, status FROM puzzles WHERE game_slug = 'rarity' AND utc_date = $1 FOR UPDATE`,
        [d],
      );
      const row = r.rows[0];
      if (!row || row.status === "published") return;
      // Allocate the next game-wide number inside the same transaction.
      const n = await c.query<{ n: string }>(
        `SELECT COALESCE(max(display_number), 0) + 1 AS n FROM puzzles
         WHERE game_slug = 'rarity' AND display_number IS NOT NULL`,
      );
      const num = Number(n.rows[0]!.n);
      const upd = await c.query(
        `UPDATE puzzles SET status = 'published', display_number = $2 WHERE id = $1 AND status = 'scheduled'`,
        [row.id, num],
      );
      if (upd.rowCount === 0) throw new Error(`Publication lost the race for ${d} #${num} — rerun.`);
      await c.query(
        `UPDATE games SET launch_date = LEAST(COALESCE(launch_date, $1::date), $1::date) WHERE slug = 'rarity'`,
        [d],
      );
      console.log(`Published ${d} as #${num}.`);
    }).catch((e) => fail(String(e)));
  }

  // -- Verify the status endpoint reflects the release (E38). -----------------
  const base = process.env.DK_BASE ?? process.env.APP_URL ?? "http://localhost:3030";
  try {
    const res = await fetch(`${base}/api/game/rarity/status`);
    const body = (await res.json()) as { ok?: boolean; puzzle?: { date: string } | null; archive?: unknown[] };
    if (!body.ok) fail(`Status endpoint did not report ok after publishing.`);
    console.log(`Status endpoint verified: today=${body.puzzle?.date ?? "none"}, archive entries=${Array.isArray(body.archive) ? body.archive.length : "?"}.`);
  } catch {
    console.warn(`Could not reach ${base} to verify the status endpoint — check manually.`);
  }

  await stopDb();
}

// Only run the CLI when executed directly; importing this module (tests)
// must not trigger the release flow.
import { pathToFileURL } from "node:url";
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
