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
  const body: unknown = await req.json().catch(() => null);
  const result = await createReport(body);
  if (!result.ok) {
    return NextResponse.json({ ok: false, code: "invalid", message: result.message }, { status: 400 });
  }
  await withClient(async (c) => {
    await recordEvent(c, "rarity", new Date().toISOString().slice(0, 10), "report", {});
  }).catch((error: unknown) => {
    console.warn("Could not record report analytics", error);
  });
  return NextResponse.json({ ok: true });
}
