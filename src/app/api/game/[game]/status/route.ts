import { NextRequest, NextResponse } from "next/server";
import { readGuest, GAME_SLUGS } from "@/server/api-helpers";
import { getGame, getPublishedPuzzle, listArchiveIndex } from "@/server/services/puzzles";
import { getAttemptState, computeStreaks } from "@/server/services/attempts";
import { hasPlus } from "@/server/services/entitlements";
import { getClock, dateEnd, utcDate } from "@/domain/clock";
import { withClient } from "@/server/db/client";
import { config } from "@/server/env";

/** Read-only status: never creates an attempt. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ game: string }> }) {
  const { game } = await ctx.params;
  if (!GAME_SLUGS.includes(game as "rarity")) {
    return NextResponse.json({ ok: false, code: "not-found", message: "Game not released." }, { status: 404 });
  }
  const gameRow = await getGame(game);
  if (!gameRow) {
    return NextResponse.json({ ok: false, code: "not-found", message: "Game not found." }, { status: 404 });
  }
  const now = getClock()();
  const today = utcDate(now);
  const guestCtx = await readGuest(req);
  const puzzle = await getPublishedPuzzle(game, today);
  const archive = await listArchiveIndex(game, guestCtx.guest.id);

  let attempt: { id: string; phase: string } | null = null;
  if (puzzle) {
    // Does this guest have any attempt (daily or archive) for today's puzzle?
    const rows = await withClient(async (c) =>
      c.query<{ id: string; state: string; mode: string }>(
        `SELECT id, state, mode FROM attempts WHERE guest_id = $1 AND puzzle_id = $2
         ORDER BY (mode = 'daily') DESC LIMIT 1`,
        [guestCtx.guest.id, puzzle.id],
      ),
    );
    const a = rows.rows[0];
    if (a) {
      const state = await getAttemptState(guestCtx.guest.id, a.id);
      attempt = state ? { id: a.id, phase: state.phase } : null;
    }
  }
  const streaks = await computeStreaks(guestCtx.guest.id, game);
  const plus = await hasPlus(guestCtx.guest.id);

  // E26: 00:00–00:30 UTC — an unfinished ranked daily from "yesterday" is still
  // inside its 30-minute finish window. Surface a continue affordance while
  // keeping today's puzzle primary.
  let yesterdayContinue: { attemptId: string; date: string } | null = null;
  const minutesPastMidnight = now.getUTCHours() * 60 + now.getUTCMinutes();
  if (minutesPastMidnight < 30) {
    const y = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 86_400_000);
    const yDate = utcDate(y);
    const yPuzzle = await getPublishedPuzzle(game, yDate);
    if (yPuzzle) {
      const rows = await withClient(async (c) =>
        c.query<{ id: string; state: string; daily_expires_at: Date | null }>(
          `SELECT id, state, daily_expires_at FROM attempts
           WHERE guest_id = $1 AND puzzle_id = $2 AND mode = 'daily' AND state = 'active'
           ORDER BY started_at DESC LIMIT 1`,
          [guestCtx.guest.id, yPuzzle.id],
        ),
      );
      const a = rows.rows[0];
      if (a && a.daily_expires_at && a.daily_expires_at.getTime() > now.getTime()) {
        yesterdayContinue = { attemptId: a.id, date: yDate };
      }
    }
  }

  const res = NextResponse.json({
    ok: true,
    game: { slug: game, displayName: gameRow.display_name, copy: gameRow.copy },
    serverDate: today,
    puzzle: puzzle
      ? { date: puzzle.utcDate, displayNumber: puzzle.displayNumber, themeTag: puzzle.themeTag, themeSubtitle: puzzle.themeSubtitle }
      : null,
    attempt,
    plus,
    yesterdayContinue,
    streaks,
    nextReset: dateEnd(today).toISOString(),
    archive: archive.slice(0, 30),
  });
  if (guestCtx.cookieToSet) {
    res.cookies.set(guestCtx.cookieToSet.name, guestCtx.cookieToSet.value, {
      httpOnly: true,
      sameSite: "lax",
      secure: guestCtx.cookieToSet.secure,
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  void config;
  return res;
}
