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
import { stopDb, tx, withClient } from "../src/server/db/client";
import { runMigrations } from "../src/server/db/migrate";
import { utcDate } from "../src/domain/clock";
import type { PoolClient } from "pg";
import { promptRevisionId, resolvePromptReferences, validate, type ContentFile, type PuzzleDef } from "./import";

export type { ContentFile } from "./import";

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
  if (!raw._meta.approvedBy?.trim()) {
    return { ok: false, refusal: `"${raw._meta.name}" records no approval. Add _meta.approvedBy (and approvedAt) after the editor signs off.` };
  }
  if (/demo|fixture|test/i.test(raw._meta.name)) {
    return { ok: false, refusal: `"${raw._meta.name}" looks like demo/fixture content. Production releases take approved content files only.` };
  }
  const dates: string[] = [];
  for (const p of raw.puzzles) {
    const d = p.utcDate;
    if (d === "TODAY") return { ok: false, refusal: `TODAY is not accepted by the release command. Give every puzzle an explicit UTC date.` };
    const date = new Date(`${d}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(date.getTime()) || utcDate(date) !== d) {
      return { ok: false, refusal: `Invalid date "${d}" — expected a real YYYY-MM-DD date.` };
    }
    if (d < today) return { ok: false, refusal: `Release date ${d} is in the past; publishing old dates requires editorial intervention, not this command.` };
    dates.push(d);
  }
  if (raw.puzzles.length === 0) return { ok: false, refusal: "No puzzles in the file." };
  if (dates.some((d, i) => dates.indexOf(d) !== i)) return { ok: false, refusal: "Duplicate release dates in the file." };
  return { ok: true, dates };
}

async function stagedPuzzle(client: PoolClient, puzzle: PuzzleDef, lock: boolean) {
  const { rows: [row] } = await client.query<{
    id: string;
    status: string;
    display_number: number | null;
    matches: boolean;
  }>(
    `SELECT id, status, display_number, (
       prompt_ids = $2::uuid[] AND theme_tag IS NOT DISTINCT FROM $3::text
       AND theme_subtitle IS NOT DISTINCT FROM $4::text
       AND correction_note IS NOT DISTINCT FROM $5::text
       AND correction_date IS NOT DISTINCT FROM $6::date
     ) AS matches FROM puzzles WHERE game_slug = 'rarity' AND utc_date = $1${lock ? " FOR UPDATE" : ""}`,
    [puzzle.utcDate, puzzle.prompts.map(promptRevisionId), puzzle.themeTag ?? null,
      puzzle.themeSubtitle ?? null, puzzle.correctionNote ?? null, puzzle.correctionDate ?? null],
  );
  if (!row) throw new Error(`Puzzle ${puzzle.utcDate} is not staged. Import the reviewed file first.`);
  if (!row.matches) throw new Error(`Puzzle ${puzzle.utcDate} differs from the reviewed file. Confirm the staged content before publishing.`);
  if (row.status !== "scheduled" && row.status !== "published") {
    throw new Error(`Puzzle ${puzzle.utcDate} is ${row.status}. Only scheduled puzzles can be published.`);
  }
  return row;
}

export async function publishStagedPuzzles(puzzles: PuzzleDef[]): Promise<string[]> {
  return tx(async (client) => {
    await client.query("SELECT slug FROM games WHERE slug = 'rarity' FOR UPDATE");
    const report: string[] = [];
    for (const puzzle of puzzles) {
      const row = await stagedPuzzle(client, puzzle, true);
      if (row.status === "published") continue;
      const { rows: [next] } = await client.query<{ n: number }>(
        `SELECT COALESCE(max(display_number), 0) + 1 AS n FROM puzzles
         WHERE game_slug = 'rarity' AND display_number IS NOT NULL`,
      );
      await client.query(
        "UPDATE puzzles SET status = 'published', display_number = $2, fixture = false WHERE id = $1",
        [row.id, next!.n],
      );
      await client.query(
        "UPDATE games SET launch_date = LEAST(COALESCE(launch_date, $1::date), $1::date) WHERE slug = 'rarity'",
        [puzzle.utcDate],
      );
      report.push(`Published ${puzzle.utcDate} as #${next!.n}.`);
    }
    return report;
  });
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
  const source = JSON.parse(fs.readFileSync(filePath, "utf8")) as ContentFile;
  const raw = { ...source, puzzles: source.puzzles.map((p) => ({ ...p, utcDate: dateOverride ?? p.utcDate })) };

  // -- Gates 1+2: approved content only, explicit dates. ------------------------
  const today = utcDate(new Date());
  const checked = checkRelease(raw, today);
  if (!checked.ok) fail(checked.refusal);
  const content = resolvePromptReferences({ ...raw, _meta: { ...raw._meta, live: true } });
  validate(content);

  // -- Gate 3: every puzzle must already be staged by the importer. -----------
  await runMigrations();
  const report = await withClient(async (client) => {
    const lines: string[] = [];
    for (const puzzle of content.puzzles) {
      const row = await stagedPuzzle(client, puzzle, false);
      lines.push(row.status === "published"
        ? `${puzzle.utcDate}: already published as #${row.display_number} — frozen, skipped.`
        : `${puzzle.utcDate}: staged → will publish.`);
    }
    return lines;
  });

  console.log(`Release plan for "${raw._meta.name}" (approved by ${raw._meta.approvedBy} at ${raw._meta.approvedAt ?? "unknown"}):`);
  for (const line of report) console.log(`  ${line}`);
  if (!publish) {
    console.log("Dry run only. Re-run with --publish to release.");
    await stopDb();
    return;
  }

  for (const line of await publishStagedPuzzles(content.puzzles)) console.log(line);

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
