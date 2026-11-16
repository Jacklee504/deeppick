/**
 * Answer-key leak scan (handoff: "Test today's five ordinary prompt payloads
 * and rendered client bundles for hidden keys").
 *
 * Scans what a fresh guest can see for labels (canonical names + aliases) of
 * every published-today and scheduled puzzle:
 *   - rendered pages (/ , /rarity, /rarity/collection, /rarity/archive)
 *   - every JS chunk referenced by those pages
 *   - API payloads: status, start (armed round 1), attempt state
 *
 * Prompt text and scope notes are masked before matching (they are public and
 * may legitimately mention answer words, e.g. "Hummus variants must keep…").
 * Exits 1 on any leak. Run against a live dev/preview server.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stopDb, getPool } from "../src/server/db/client";
import { runMigrations } from "../src/server/db/migrate";
import { normalize } from "../src/domain/text";
import { utcDate } from "../src/domain/clock";

const BASE = process.env.DK_BASE ?? "http://localhost:3030";
const TIMEOUT = 10_000;

type PuzzleRow = {
  id: string;
  utc_date: Date;
  status: string;
  prompt_ids: string[];
};

async function fetchText(url: string, init?: RequestInit): Promise<string> {
  const res = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT) });
  return res.text();
}

async function main() {
  const pool = await getPool();
  await runMigrations();
  const today = utcDate(new Date());

  // Labels of every published-today and scheduled puzzle, with their prompts' public text.
  // Fixture insertions (unapproved drafts — commitment 2) are excluded: they are
  // never released, so their labels cannot leak into production surfaces.
  const puzzles = await pool.query<PuzzleRow>(
    `SELECT id, utc_date, status, prompt_ids FROM puzzles
     WHERE game_slug = 'rarity' AND status IN ('published','scheduled')
       AND utc_date >= $1::date AND fixture = false
     ORDER BY utc_date`,
    [today],
  );
  const rows = puzzles.rows;
  if (rows.length === 0) {
    console.log("No published/scheduled puzzle for today — nothing to scan.");
    return;
  }

  const labels = new Set<string>(); // raw display labels
  const publicTexts: string[] = []; // prompt_text + scope_note (masked out before matching)
  for (const p of rows) {
    for (const revId of p.prompt_ids as string[]) {
      const rev = await pool.query<{ prompt_text: string; scope_note: string }>(
        "SELECT prompt_text, scope_note FROM prompt_revisions WHERE id = $1",
        [revId],
      );
      if (rev.rows[0]) publicTexts.push(rev.rows[0].prompt_text, rev.rows[0].scope_note);
      const ans = await pool.query<{ canonical_name: string; alias: string | null }>(
        `SELECT canonical_name, alias FROM prompt_answers pa
         LEFT JOIN prompt_answer_aliases al ON al.answer_id = pa.id
         WHERE pa.revision_id = $1`,
        [revId],
      );
      for (const a of ans.rows) {
        labels.add(a.canonical_name);
        if (a.alias) labels.add(a.alias);
      }
    }
  }
  console.log(`Scanning for ${labels.size} secret labels across ${rows.length} puzzle(s).`);

  const mask = (body: string): string => {
    let out = body;
    for (const t of publicTexts) {
      if (t && out.includes(t)) out = out.split(t).join(" ".repeat(t.length));
    }
    return out;
  };

  let leaks = 0;
  const check = (where: string, body: string) => {
    const masked = mask(body);
    for (const label of labels) {
      const key = normalize(label);
      if (key.length < 4) continue; // avoid matching stray short words in minified code
      const re = new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (re.test(masked)) {
        leaks++;
        console.error(`  LEAK [${where}]: "${label}"`);
      }
    }
  };

  // 1. Public pages + their JS chunks.
  const chunkUrls = new Set<string>();
  for (const page of ["/", "/rarity", "/rarity/collection", "/rarity/archive", "/privacy", "/rarity/how-to-play"]) {
    const html = await fetchText(BASE + page);
    check(`page ${page}`, html);
    for (const m of html.matchAll(/src="([^"]*\.js[^"]*)"/g)) {
      chunkUrls.add(new URL(m[1]!, BASE).toString());
    }
  }
  for (const url of chunkUrls) {
    const js = await fetchText(url);
    check(`bundle ${url.replace(BASE, "")}`, js);
  }

  // 2. API payloads as a fresh guest (status + start → armed round).
  const res = await fetch(`${BASE}/api/game/rarity/status`, { signal: AbortSignal.timeout(TIMEOUT) });
  check("api status", JSON.stringify(await res.json()));
  const startRes = await fetch(`${BASE}/api/game/rarity/start`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ mode: "daily" }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const startBody = JSON.stringify(await startRes.json());
  check("api start (armed round 1)", startBody);
  const startJson = JSON.parse(startBody) as { ok: boolean; state?: { attemptId?: string; phase?: string } };
  if (startJson.ok && startJson.state?.attemptId) {
    const stateRes = await fetch(`${BASE}/api/attempt/${startJson.state.attemptId}/state`, {
      signal: AbortSignal.timeout(TIMEOUT),
    });
    check("api attempt state", JSON.stringify(await stateRes.json()));
  }

  if (leaks > 0) {
    console.error(`LEAK SCAN FAILED: ${leaks} leak(s).`);
    process.exitCode = 1;
  } else {
    console.log("LEAK SCAN PASSED: no answer labels outside prompt/scope text.");
  }
  await stopDb();
}

const selfPath = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === selfPath) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
