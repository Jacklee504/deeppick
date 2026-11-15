import { NextRequest, NextResponse } from "next/server";
import { readGuest, guardMutation } from "@/server/api-helpers";
import { advance } from "@/server/services/attempts";

/** First successful advance opens the next prompt or returns the recap. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const guestCtx = await readGuest(req);
  const blocked = await guardMutation(req, guestCtx.guest.id);
  if (blocked) {
    return NextResponse.json({ ok: false, code: "rate-limited", message: blocked.message }, { status: blocked.status });
  }
  const body = (await req.json().catch(() => ({}))) as { resolvedOrdinal?: number; requestId?: string };
  if (!body.resolvedOrdinal || !body.requestId) {
    return NextResponse.json(
      { ok: false, code: "bad-request", message: "resolvedOrdinal and requestId are required." },
      { status: 400 },
    );
  }
  const result = await advance(guestCtx.guest.id, id, body.resolvedOrdinal, body.requestId);
  if (!result.ok) {
    return NextResponse.json({ ok: false, code: result.code, message: result.message }, { status: result.status });
  }
  return NextResponse.json({ ok: true, state: result.state });
}
