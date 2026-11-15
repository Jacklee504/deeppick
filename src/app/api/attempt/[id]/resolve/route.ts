import { NextRequest, NextResponse } from "next/server";
import { readGuest, guardMutation } from "@/server/api-helpers";
import { resolveRound } from "@/server/services/attempts";

/** One explicit submission; the first accepted answer resolves the round. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const guestCtx = await readGuest(req);
  const blocked = await guardMutation(req, guestCtx.guest.id);
  if (blocked) {
    return NextResponse.json({ ok: false, code: "rate-limited", message: blocked.message }, { status: blocked.status });
  }
  const body = (await req.json().catch(() => ({}))) as {
    ordinal?: number;
    requestId?: string;
    action?: string;
    value?: string;
    candidateToken?: string;
  };
  if (!body.ordinal || !body.requestId || !body.action) {
    return NextResponse.json(
      { ok: false, code: "bad-request", message: "ordinal, requestId and action are required." },
      { status: 400 },
    );
  }
  if (!["submit", "pass", "confirm"].includes(body.action)) {
    return NextResponse.json({ ok: false, code: "bad-request", message: "Unknown action." }, { status: 400 });
  }
  const result = await resolveRound({
    attemptId: id,
    guestId: guestCtx.guest.id,
    ordinal: body.ordinal,
    requestId: body.requestId,
    action: body.action as "submit" | "pass" | "confirm",
    value: body.value,
    candidateToken: body.candidateToken,
  });
  if ("state" in result && (result as { recoverable?: boolean }).recoverable) {
    const r = result as { code: string; message: string; state: unknown; suggestion?: unknown };
    return NextResponse.json({ ok: false, code: r.code, message: r.message, state: r.state, suggestion: (r.state as { suggestion?: unknown }).suggestion });
  }
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, code: result.code, message: result.message },
      { status: "status" in result ? result.status : 400 },
    );
  }
  return NextResponse.json({ ok: true, state: result.state });
}
