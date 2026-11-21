import { NextRequest, NextResponse } from "next/server";
import { readGuest, guardMutation } from "@/server/api-helpers";
import { createShare, getShare, publicBase, spoilerFreeText } from "@/server/services/share";
import { computeStreaks } from "@/server/services/attempts";

/** Create the spoiler-free share link for an owned completed attempt. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const guestCtx = await readGuest(req);
  const blocked = await guardMutation(req, guestCtx.guest.id);
  if (blocked) {
    return NextResponse.json({ ok: false, code: "rate-limited", message: blocked.message }, { status: blocked.status });
  }
  const body = (await req.json().catch(() => ({}))) as { comparison?: boolean };
  const created = await createShare(guestCtx.guest.id, id, Boolean(body.comparison));
  if (!created.ok) {
    return NextResponse.json({ ok: false, code: created.code, message: created.message }, { status: created.status });
  }
  const payload = await getShare(created.token, guestCtx.guest.id);
  const url = `${publicBase(req.nextUrl.origin)}/result/${created.token}`;
  // A ranked daily share carries the owner's streak (a number, not a spoiler).
  const streak =
    payload && payload.mode === "daily"
      ? (await computeStreaks(guestCtx.guest.id, payload.gameSlug)).current
      : undefined;
  const text = payload
    ? spoilerFreeText({
        gameSlug: payload.gameSlug,
        displayNumber: payload.displayNumber,
        date: payload.date,
        total: payload.total,
        maxTotal: payload.maxTotal,
        marks: payload.marks,
        themeTag: payload.themeTag,
        mode: payload.mode,
        streak,
        url,
      })
    : "";
  return NextResponse.json({ ok: true, token: created.token, url, text });
}
