/**
 * Share results: opaque tokens, spoiler-free payloads, optional comparison
 * only for viewers who completed the same puzzle. Possession of a link grants
 * the intended share view only; the owner can revoke.
 */
import { newUuid, newToken } from "../crypto";
import { getClock } from "@/domain/clock";
import { withClient, tx } from "../db/client";
import { recordEvent } from "./analytics";
import type { RecapDTO } from "./attempts";

export type SharePayload = {
  token: string;
  gameSlug: string;
  date: string;
  displayNumber: number;
  mode: RecapDTO["mode"];
  total: number;
  maxTotal: number;
  marks: { ordinal: number; outcomeLabel: string }[];
  comparison?: null | {
    enabled: true;
    viewerCompleted: boolean;
    rounds?: {
      ordinal: number;
      ownerOutcomeLabel: string;
      ownerAnswer?: string;
      viewerOutcomeLabel?: string;
      viewerAnswer?: string;
    }[];
  };
  revoked?: boolean;
  themeTag?: string | null;
};

const OUTCOME_LABELS: Record<string, string> = {
  correct: "Found",
  pass: "Passed",
  timeout: "Timed out",
  unrecognised: "Answer not recognised",
};

export function spoilerFreeText(p: {
  gameSlug: string;
  displayNumber: number;
  date: string;
  total: number;
  maxTotal: number;
  marks: { ordinal: number; outcomeLabel: string }[];
  themeTag?: string | null;
}): string {
  const marks = p.marks.map((m) => `Round ${m.ordinal}: ${m.outcomeLabel}`).join("\n");
  // E52: a short theme name is safe for sharing (it cannot reveal an answer).
  const theme = p.themeTag ? `Theme: ${p.themeTag}\n` : "";
  const displayName = p.gameSlug === "rarity" ? "Deep Pick Rarity" : p.gameSlug;
  return `${displayName} #${p.displayNumber} — ${p.date}\n${theme}Total: ${p.total}/${p.maxTotal}\n${marks}\nNo answers are revealed. Play it at https://${process.env.APP_URL?.replace(/^https?:\/\//, "") ?? "localhost:3030"}/${p.gameSlug}`;
}

export async function createShare(
  guestId: string,
  attemptId: string,
  comparison: boolean,
): Promise<{ ok: true; token: string } | { ok: false; status: number; code: string; message: string }> {
  return tx(async (c) => {
    const att = await c.query<{ id: string; guest_id: string; state: string; puzzle_id: string }>(
      "SELECT id, guest_id, state, puzzle_id FROM attempts WHERE id = $1 FOR UPDATE",
      [attemptId],
    );
    const attempt = att.rows[0];
    if (!attempt || attempt.guest_id !== guestId) {
      return { ok: false, status: 404, code: "not-found", message: "Attempt not found." };
    }
    if (attempt.state !== "completed") {
      return { ok: false, status: 409, code: "not-completed", message: "Finish the run before sharing." };
    }
    const token = newToken(18);
    await c.query(
      "INSERT INTO share_results (token, attempt_id, comparison) VALUES ($1, $2, $3)",
      [token, attemptId, comparison],
    );
    const puzzle = await c.query<{ game_slug: string; utc_date: string }>(
      "SELECT game_slug, utc_date::text AS utc_date FROM puzzles WHERE id = $1",
      [attempt.puzzle_id],
    );
    await recordEvent(c, puzzle.rows[0]!.game_slug, puzzle.rows[0]!.utc_date, "share", {});
    return { ok: true, token };
  });
}

export async function revokeShare(
  guestId: string,
  token: string,
): Promise<{ ok: true } | { ok: false; status: number; code: string; message: string }> {
  return withClient(async (c) => {
    const r = await c.query<{ attempt_id: string; guest_id: string }>(
      `SELECT s.attempt_id, a.guest_id FROM share_results s
       JOIN attempts a ON a.id = s.attempt_id WHERE s.token = $1`,
      [token],
    );
    if (!r.rows[0] || r.rows[0].guest_id !== guestId) {
      return { ok: false, status: 404, code: "not-found", message: "Share link not found." };
    }
    await c.query("UPDATE share_results SET revoked_at = $1 WHERE token = $2", [getClock()(), token]);
    return { ok: true };
  });
}

/** Spoiler-safe read. Never exposes prompts, free text or canonical answers
 *  unless the viewer completed the same puzzle and comparison was enabled. */
export async function getShare(token: string, viewerGuestId?: string): Promise<SharePayload | null> {
  return withClient(async (c) => {
    const r = await c.query<{
      token: string;
      comparison: boolean;
      revoked_at: Date | null;
      attempt_id: string;
      mode: string;
      score: number;
      state: string;
      puzzle_id: string;
      owner_guest: string;
      game_slug: string;
      utc_date: string;
      display_number: number;
      theme_tag: string | null;
    }>(
      `SELECT s.token, s.comparison, s.revoked_at, a.id AS attempt_id, a.mode, a.score, a.state,
              a.puzzle_id, a.guest_id AS owner_guest,
              p.game_slug, p.utc_date::text AS utc_date, p.display_number, p.theme_tag
       FROM share_results s
       JOIN attempts a ON a.id = s.attempt_id
       JOIN puzzles p ON p.id = a.puzzle_id
       WHERE s.token = $1`,
      [token],
    );
    const row = r.rows[0];
    if (!row || row.revoked_at || row.state !== "completed") return null;

    const rounds = await c.query<{ ordinal: number; outcome: string | null }>(
      "SELECT ordinal, outcome FROM attempt_rounds WHERE attempt_id = $1 ORDER BY ordinal",
      [row.attempt_id],
    );
    const marks = rounds.rows.map((rr) => ({
      ordinal: rr.ordinal,
      outcomeLabel: OUTCOME_LABELS[rr.outcome ?? "pass"] ?? "Miss",
    }));

    let comparison: SharePayload["comparison"] = null;
    if (row.comparison) {
      let viewerCompleted = false;
      if (viewerGuestId) {
        const v = await c.query(
          `SELECT 1 FROM attempts WHERE guest_id = $1 AND puzzle_id = $2 AND state = 'completed' LIMIT 1`,
          [viewerGuestId, row.puzzle_id],
        );
        viewerCompleted = (v.rowCount ?? 0) > 0;
      }
      if (viewerCompleted) {
        // Reveal only the displayed guess or canonical answer and outcome needed.
        const detail = await c.query<{ ordinal: number; outcome: string | null; submitted_value: string | null }>(
          `SELECT ar.ordinal, ar.outcome, ar.submitted_value
           FROM attempt_rounds ar WHERE ar.attempt_id = $1 ORDER BY ar.ordinal`,
          [row.attempt_id],
        );
        const viewerRounds = await c.query<{ ordinal: number; outcome: string | null; submitted_value: string | null }>(
          `SELECT ar.ordinal, ar.outcome, ar.submitted_value
           FROM attempt_rounds ar
           JOIN attempts a ON a.id = ar.attempt_id
           WHERE a.guest_id = $1 AND a.puzzle_id = $2 AND a.state = 'completed'
           ORDER BY ar.ordinal`,
          [viewerGuestId, row.puzzle_id],
        );
        comparison = {
          enabled: true,
          viewerCompleted,
          rounds: detail.rows.map((dr) => {
            const vr = viewerRounds.rows.find((x) => x.ordinal === dr.ordinal);
            return {
              ordinal: dr.ordinal,
              ownerOutcomeLabel: OUTCOME_LABELS[dr.outcome ?? "pass"] ?? "Miss",
              ownerAnswer: dr.outcome === "correct" ? undefined : undefined, // never leak free text
              viewerOutcomeLabel: vr ? (OUTCOME_LABELS[vr.outcome ?? "pass"] ?? "Miss") : undefined,
              viewerAnswer: vr?.outcome === "correct" ? undefined : undefined,
            };
          }),
        };
      } else {
        comparison = { enabled: true, viewerCompleted: false };
      }
    }
    void newUuid;
    return {
      token: row.token,
      gameSlug: row.game_slug,
      date: row.utc_date,
      displayNumber: row.display_number,
      mode: row.mode as SharePayload["mode"],
      total: row.score,
      maxTotal: 500,
      marks,
      comparison,
      themeTag: row.theme_tag,
    };
  });
}
