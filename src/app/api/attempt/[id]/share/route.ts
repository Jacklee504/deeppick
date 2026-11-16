import { NextRequest, NextResponse } from "next/server";
import { readGuest, guardMutation } from "@/server/api-helpers";
import { createShare, spoilerFreeText, type SharePayload } from "@/server/services/share";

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
  const { getShare } = await import("@/server/services/share");
  const payload = await getShare(created.token, guestCtx.guest.id);
  const sharePayload = payload as SharePayload | null;
  const text = sharePayload
    ? spoilerFreeText({
        gameSlug: sharePayload.gameSlug,
        displayNumber: sharePayload.displayNumber,
        date: sharePayload.date,
        total: sharePayload.total,
        maxTotal: sharePayload.maxTotal,
        marks: sharePayload.marks,
        themeTag: sharePayload.themeTag,
      })
    : "";
  return NextResponse.json({ ok: true, token: created.token, url: `/result/${created.token}`, text });
}
