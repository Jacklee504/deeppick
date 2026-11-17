import { NextRequest, NextResponse } from "next/server";
import { readGuest, guardMutation, GAME_SLUGS } from "@/server/api-helpers";
import { startOrResume } from "@/server/services/attempts";

/** Start creates or resumes an attempt and returns its current state. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ game: string }> }) {
  const { game } = await ctx.params;
  if (!GAME_SLUGS.includes(game as "rarity")) {
    return NextResponse.json({ ok: false, code: "not-found", message: "Game not released." }, { status: 404 });
  }
  const guestCtx = await readGuest(req);
  const blocked = await guardMutation(req, guestCtx.guest.id);
  if (blocked) {
    return NextResponse.json({ ok: false, code: "rate-limited", message: blocked.message }, { status: blocked.status });
  }
  const body = (await req.json().catch(() => ({}))) as { date?: string; mode?: string; replay?: boolean };
  const mode = body.mode === "archive" ? "archive" : "daily";
  const result = await startOrResume(guestCtx.guest.id, game, { date: body.date, mode, replay: body.replay === true });
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, code: result.code, message: result.message },
      { status: result.status },
    );
  }
  const res = NextResponse.json({ ok: true, state: result.state, puzzle: result.puzzle });
  if (guestCtx.cookieToSet) {
    res.cookies.set(guestCtx.cookieToSet.name, guestCtx.cookieToSet.value, {
      httpOnly: true,
      sameSite: "lax",
      secure: guestCtx.cookieToSet.secure,
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}
