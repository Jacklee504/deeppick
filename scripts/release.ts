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
 *   npx tsx scripts/release.ts <content.json> --renew [--from=YYYY-MM-DD] [--check | --publish]
 */
import fs from "node:fs";
import path from "node:path";
import { stopDb, tx, withClient } from "../src/server/db/client";
import { runMigrations } from "../src/server/db/migrate";
import { addDays, utcDate } from "../src/domain/clock";
import type { PoolClient } from "pg";
import { promptRevisionId, resolvePromptReferences, storePuzzles, validate, type ContentFile, type PuzzleDef } from "./import";

export type { ContentFile } from "./import";

function fail(msg: string): never {
  console.error(`RELEASE REFUSED: ${msg}`);
  process.exit(1);
}

function isUtcDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && utcDate(date) === value;
}

/** Release gates (E38). Renewal may read historical dates so it can skip them. */
export function checkRelease(
  raw: ContentFile,
  today: string,
  allowPast = false,
): { ok: true; dates: string[] } | { ok: false; refusal: string } {
  if (!raw._meta.approvedBy?.trim()) {
    return { ok: false, refusal: `"${raw._meta.name}" records no approval. Add _meta.approvedBy (and approvedAt) after the editor signs off.` };
  }
  if (/demo|fixture|test/i.test(raw._meta.name)) {
    return { ok: false, refusal: `"${raw._meta.name}" looks like demo/fixture content. Production releases take approved content files only.` };
  }
  if (!raw._meta.approvedAt || !isUtcDate(raw._meta.approvedAt) || raw._meta.approvedAt > today) {
    return { ok: false, refusal: "Approval needs an actual review date (approvedAt) on or before today, in YYYY-MM-DD UTC." };
  }
  const dates: string[] = [];
  for (const p of raw.puzzles) {
    const d = p.utcDate;
    if (d === "TODAY") return { ok: false, refusal: `TODAY is not accepted by the release command. Give every puzzle an explicit UTC date.` };
    if (!isUtcDate(d)) {
      return { ok: false, refusal: `Invalid date "${d}" — expected a real YYYY-MM-DD date.` };
    }
    if (d < today && !allowPast) return { ok: false, refusal: `Release date ${d} is in the past; publishing old dates requires editorial intervention, not this command.` };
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

async function publishPuzzles(client: PoolClient, puzzles: PuzzleDef[]): Promise<string[]> {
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
}

export async function publishStagedPuzzles(puzzles: PuzzleDef[]): Promise<string[]> {
  return tx(async (client) => {
    await client.query("SELECT slug FROM games WHERE slug = 'rarity' FOR UPDATE");
    return publishPuzzles(client, puzzles);
  });
}

export async function verifyReleaseStatus(response: Response, expectedDate?: string): Promise<string> {
  if (!response.ok) throw new Error(`Status endpoint returned HTTP ${response.status}.`);
  const body = (await response.json()) as { ok?: boolean; puzzle?: { date?: string } | null; archive?: unknown[] } | null;
  if (body?.ok !== true) throw new Error("Status endpoint did not report success.");
  if (expectedDate && body.puzzle?.date !== expectedDate) {
    throw new Error(`Status endpoint did not show the published ${expectedDate} Daily Dig.`);
  }
  return `today=${body.puzzle?.date ?? "none"}, archive entries=${Array.isArray(body.archive) ? body.archive.length : "?"}`;
}

async function confirmLiveRelease(expectedDate?: string) {
  const base = process.env.DK_BASE ?? process.env.APP_URL ?? "http://localhost:3030";
  try {
    const status = await verifyReleaseStatus(await fetch(new URL("/api/game/rarity/status", base), {
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    }), expectedDate);
    console.log(`Status endpoint verified: ${status}.`);
  } catch (error) {
    console.error(`Database publication completed, but live verification failed: ${error instanceof Error ? error.message : "Unknown error"}`);
    process.exitCode = 1;
  }
}

const RENEWAL_DAYS = 14;

function coverageGaps(start: string, available: Set<string>): string[] {
  return Array.from({ length: RENEWAL_DAYS }, (_, i) => addDays(start, i))
    .filter((date) => !available.has(date));
}

export function checkRenewalFile(raw: ContentFile, today: string, start: string) {
  const checked = checkRelease(raw, today, true);
  if (!checked.ok) throw new Error(checked.refusal);
  const eligible = raw.puzzles.filter((puzzle) => puzzle.utcDate >= today)
    .sort((a, b) => a.utcDate.localeCompare(b.utcDate));
  const content = resolvePromptReferences({
    ...raw,
    _meta: { ...raw._meta, live: true },
    puzzles: eligible,
  });
  validate(content);
  const gaps = coverageGaps(start, new Set(content.puzzles.map(({ utcDate }) => utcDate)));
  return { content, gaps };
}

export async function renewDailyDigs(raw: ContentFile, today: string, publish: boolean, start = today) {
  const { content } = checkRenewalFile(raw, today, start);
  if (publish) await runMigrations();

  const renew = async (client: PoolClient) => {
    if (publish) await client.query("SELECT slug FROM games WHERE slug = 'rarity' FOR UPDATE");
    const lastDay = addDays(start, RENEWAL_DAYS - 1);
    const { rows } = await client.query<{
      date: string; status: string; backfill: boolean; ready: boolean;
    }>(
      `SELECT utc_date::text AS date, status, backfill,
              status = 'published' AND NOT fixture AND NOT backfill AND display_number IS NOT NULL AS ready
       FROM puzzles WHERE game_slug = 'rarity' AND
         (utc_date BETWEEN $1 AND $2 OR utc_date = ANY($3::date[]))`,
      [start, lastDay, content.puzzles.map((puzzle) => puzzle.utcDate)],
    );
    const existing = new Map(rows.map((row) => [row.date, row]));
    const readyDates = new Set(rows.filter((row) => row.ready).map((row) => row.date));
    const missing: PuzzleDef[] = [];
    const pending: string[] = [];
    for (const puzzle of content.puzzles) {
      const row = existing.get(puzzle.utcDate);
      if (!row) {
        missing.push(puzzle);
      } else {
        await stagedPuzzle(client, puzzle, publish);
        if (row.backfill || (row.status === "published" && !row.ready)) {
          throw new Error(`Puzzle ${puzzle.utcDate} does not qualify for ranked coverage.`);
        }
      }
      if (!row?.ready) pending.push(puzzle.utcDate);
      readyDates.add(puzzle.utcDate);
    }

    let published: string[] = [];
    if (publish && pending.length) {
      await storePuzzles(client, missing, false, today);
      published = await publishPuzzles(client, content.puzzles);
    }
    const gaps = coverageGaps(start, readyDates);
    return { gaps, pending, published };
  };
  return publish ? tx(renew) : withClient(renew);
}

async function main() {
  const args = process.argv.slice(2);
  const fileArg = args.find((a) => !a.startsWith("--"));
  if (!fileArg) {
    console.error("Usage: npx tsx scripts/release.ts <content.json> [--publish] [--date=YYYY-MM-DD | --renew]");
    process.exit(1);
  }
  const publish = args.includes("--publish");
  const renew = args.includes("--renew");
  const check = args.includes("--check");
  const today = utcDate(new Date());
  const from = args.find((a) => a.startsWith("--from="))?.slice(7);
  const start = from ?? today;
  const dateOverride = args.find((a) => a.startsWith("--date="))?.slice(7);
  if (renew && dateOverride !== undefined) fail("--renew requires the approved batch's original dates. Omit --date.");
  if ((check || from !== undefined) && !renew) fail("--check and --from require --renew.");
  if (check && publish) fail("--check cannot be combined with --publish.");
  if (!isUtcDate(start) || start < today) fail("--from must be a valid UTC date on or after today.");

  const filePath = path.resolve(process.cwd(), fileArg);
  if (publish && process.env.DK_DEPLOYMENT === "production") {
    const base = process.env.DK_BASE ?? process.env.APP_URL;
    if (!base || URL.parse(base)?.protocol !== "https:") {
      fail("Set APP_URL (or DK_BASE) to the deployed HTTPS origin before publishing.");
    }
    const relative = path.relative(fs.realpathSync(process.cwd()), fs.realpathSync(filePath));
    if (!relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)) {
      fail("Publish from a private editorial file outside this repository.");
    }
  }
  const source = JSON.parse(fs.readFileSync(filePath, "utf8")) as ContentFile;
  const raw = { ...source, puzzles: source.puzzles.map((p) => ({ ...p, utcDate: dateOverride ?? p.utcDate })) };

  // -- Gates 1+2: approved content only, explicit dates. ------------------------
  if (renew) {
    if (check) {
      const { gaps } = checkRenewalFile(source, today, start);
      if (gaps.length) fail(`Ranked Daily Dig coverage gaps in the file: ${gaps.join(", ")}.`);
      console.log(`Editorial file validated for ${start} through ${addDays(start, RENEWAL_DAYS - 1)} UTC.`);
      return;
    }
    try {
      const result = await renewDailyDigs(source, today, publish, start);
      const lastDay = addDays(start, RENEWAL_DAYS - 1);
      for (const line of result.published) console.log(line);
      if (!publish) console.log(`Dry run. Dates to queue: ${result.pending.join(", ") || "none"}.`);
      if (result.gaps.length) {
        console.error(`Ranked Daily Dig coverage gaps: ${result.gaps.join(", ")}.`);
        process.exitCode = 1;
      } else {
        console.log(`Ranked Daily Dig coverage ${publish ? "confirmed" : "projected"} for ${start} through ${lastDay} UTC.`);
      }
      if (publish) {
        const currentDate = utcDate(new Date());
        const isCovered = currentDate >= start && currentDate <= lastDay && !result.gaps.includes(currentDate);
        await confirmLiveRelease(isCovered ? currentDate : undefined);
      }
    } finally {
      await stopDb();
    }
    return;
  }
  const checked = checkRelease(raw, today);
  if (!checked.ok) fail(checked.refusal);
  const content = resolvePromptReferences({ ...raw, _meta: { ...raw._meta, live: true } });
  validate(content);

  // -- Gate 3: every puzzle must already be staged by the importer. -----------
  if (publish) await runMigrations();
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
  try {
    const currentDate = utcDate(new Date());
    const expected = checked.dates.includes(currentDate) ? currentDate : undefined;
    await confirmLiveRelease(expected);
  } finally {
    await stopDb();
  }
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
