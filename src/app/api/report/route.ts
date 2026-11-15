import { NextRequest, NextResponse } from "next/server";
import { readGuest, guardMutation } from "@/server/api-helpers";
import { createReport } from "@/server/services/reports";
import { withClient } from "@/server/db/client";
import { recordEvent } from "@/server/services/analytics";

/** "Suggest a missing answer or correction". Private to editorial operators. */
export async function POST(req: NextRequest) {
  const guestCtx = await readGuest(req);
  const blocked = await guardMutation(req, guestCtx.guest.id);
  if (blocked) {
    return NextResponse.json({ ok: false, code: "rate-limited", message: blocked.message }, { status: blocked.status });
  }
  const body = (await req.json().catch(() => ({}))) as {
    revisionId?: string;
    proposedAnswer?: string;
    reason?: string;
    supportingUrl?: string;
    gameSlug?: string;
    date?: string;
  };
  if (!body.revisionId) {
    return NextResponse.json({ ok: false, code: "bad-request", message: "revisionId is required." }, { status: 400 });
  }
  const result = await createReport({
    revisionId: body.revisionId,
    proposedAnswer: body.proposedAnswer ?? "",
    reason: body.reason ?? "",
    supportingUrl: body.supportingUrl,
  });
  if (!result.ok) {
    return NextResponse.json({ ok: false, code: "invalid", message: result.message }, { status: 400 });
  }
  await withClient(async (c) => {
    await recordEvent(c, body.gameSlug ?? "rarity", body.date ?? new Date().toISOString().slice(0, 10), "report", {});
  });
  return NextResponse.json({ ok: true });
}
