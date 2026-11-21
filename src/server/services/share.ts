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
import { dayTitle, MISS_EMOJI, tierInfo } from "@/lib/theme";

export type SharePayload = {
  token: string;
  gameSlug: string;
  date: string;
  displayNumber: number;
  mode: RecapDTO["mode"];
  total: number;
  maxTotal: number;
  /** Outcome per round, plus the tier of a found answer. A tier name is a
   *  difficulty label, never an answer, so it is safe to share. */
  marks: ShareMark[];
  comparison?: null | {
    enabled: true;
    viewerCompleted: boolean;
    rounds?: {
      ordinal: number;
      ownerOutcomeLabel: string;
      ownerTierLabel?: string;
      ownerAnswer?: string;
      viewerOutcomeLabel?: string;
      viewerTierLabel?: string;
      viewerAnswer?: string;
    }[];
  };
  revoked?: boolean;
  themeTag?: string | null;
};

export type ShareMark = { ordinal: number; outcomeLabel: string; tierLabel?: string };

const OUTCOME_LABELS: Record<string, string> = {
  correct: "Found",
  pass: "Passed",
  timeout: "Timed out",
  unrecognised: "Answer not recognised",
};

/** One square per round, by depth: ⬜ Common … 🟨 Top find, ⬛ no find. */
export function markSquares(marks: ShareMark[]): string {
  return marks.map((m) => tierInfo(m.tierLabel)?.emoji ?? MISS_EMOJI).join("");
}

/** Plain words for the same five marks (screen readers, plain-text feeds). */
export function markWords(marks: ShareMark[]): string {
  return marks.map((m) => m.tierLabel ?? (m.outcomeLabel === "Found" ? "Found" : "No find")).join(" · ");
}

/** Absolute public base for links in share text: APP_URL in production,
 *  else the request's own origin, else the local dev server. */
export function publicBase(origin?: string): string {
  const env = process.env.APP_URL?.replace(/\/+$/, "");
  return env || origin?.replace(/\/+$/, "") || "http://localhost:3030";
}

/**
 * The text people paste into a group chat. Spoiler-free by construction:
 * game, number, total, rank title, one square + one tier word per round,
 * an optional theme name (E52) and the link. No prompts, no answers.
 */
export function spoilerFreeText(p: {
  gameSlug: string;
  displayNumber: number;
  date: string;
  total: number;
  maxTotal: number;
  marks: ShareMark[];
  themeTag?: string | null;
  mode?: string;
  streak?: number;
  /** Full share link; defaults to the game's page. */
  url?: string;
}): string {
  const displayName = p.gameSlug === "rarity" ? "Deep Pick Rarity" : p.gameSlug;
  const archive = p.mode === "archive" ? " (archive)" : "";
  const lines = [
    `${displayName} #${p.displayNumber}${archive} · ${p.total}/${p.maxTotal}`,
    markSquares(p.marks),
    markWords(p.marks),
  ];
  const extra = [dayTitle(p.total), p.streak && p.streak > 1 ? `🔥 ${p.streak}-day streak` : null]
    .filter(Boolean)
    .join(" · ");
  lines.push(extra);
  // E52: a short theme name is safe for sharing (it cannot reveal an answer).
  if (p.themeTag) lines.push(`Theme: ${p.themeTag}`);
  lines.push(p.url ?? `${publicBase()}/${p.gameSlug}`);
  return lines.join("\n");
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

    // Tier labels come from the stored outcome payload (written at resolve
    // time); free text and canonical answers are never selected here.
    const roundMarks = async (attemptId: string) =>
      (
        await c.query<{ ordinal: number; outcome: string | null; tier_label: string | null }>(
          `SELECT ordinal, outcome, outcome_payload->'acceptedAnswer'->>'tierLabel' AS tier_label
           FROM attempt_rounds WHERE attempt_id = $1 ORDER BY ordinal`,
          [attemptId],
        )
      ).rows.map((rr) => ({
        ordinal: rr.ordinal,
        outcomeLabel: OUTCOME_LABELS[rr.outcome ?? "pass"] ?? "Miss",
        ...(rr.outcome === "correct" && rr.tier_label ? { tierLabel: rr.tier_label } : {}),
      }));
    const marks: ShareMark[] = await roundMarks(row.attempt_id);

    let comparison: SharePayload["comparison"] = null;
    if (row.comparison) {
      // The viewer's own run of the same puzzle: their ranked daily if they
      // have one, else their earliest completed archive run. One attempt
      // only, so Plus practice replays never mix rounds from several runs.
      let viewerAttemptId: string | null = null;
      if (viewerGuestId) {
        const v = await c.query<{ id: string }>(
          `SELECT id FROM attempts WHERE guest_id = $1 AND puzzle_id = $2 AND state = 'completed'
           ORDER BY (mode = 'daily') DESC, completed_at ASC NULLS LAST LIMIT 1`,
          [viewerGuestId, row.puzzle_id],
        );
        viewerAttemptId = v.rows[0]?.id ?? null;
      }
      if (viewerAttemptId) {
        // Outcome and tier per round only: never free text or answers.
        const viewerMarks = await roundMarks(viewerAttemptId);
        comparison = {
          enabled: true,
          viewerCompleted: true,
          rounds: marks.map((m) => {
            const vr = viewerMarks.find((x) => x.ordinal === m.ordinal);
            return {
              ordinal: m.ordinal,
              ownerOutcomeLabel: m.outcomeLabel,
              ownerTierLabel: m.tierLabel,
              viewerOutcomeLabel: vr?.outcomeLabel,
              viewerTierLabel: vr?.tierLabel,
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
