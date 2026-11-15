import { NextRequest, NextResponse } from "next/server";
import { readGuest } from "@/server/api-helpers";
import { getAttemptState } from "@/server/services/attempts";

/** Restore authoritative state (used after reload/failure before retry). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const guestCtx = await readGuest(req);
  const state = await getAttemptState(guestCtx.guest.id, id);
  if (!state) {
    return NextResponse.json({ ok: false, code: "not-found", message: "Attempt not found." }, { status: 404 });
  }
  const res = NextResponse.json({ ok: true, state });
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
