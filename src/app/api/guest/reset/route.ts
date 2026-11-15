import { NextRequest, NextResponse } from "next/server";
import { readGuest, guardMutation } from "@/server/api-helpers";
import { tx } from "@/server/db/client";
import { recordEvent } from "@/server/services/analytics";
import { config } from "@/server/env";

/** Guest-initiated data reset ("delete my data", QUESTIONS.md E.33 — built
 *  provisionally; a formal privacy policy remains a launch decision).
 *  Deletes this guest's attempts (with rounds), collection unlocks, share
 *  results and the guest row itself, then clears the identity cookie. The
 *  next request simply starts a fresh guest. Anonymous analytics events are
 *  aggregate-only and contain no guest identifiers, so they are kept. */
export async function POST(req: NextRequest) {
  const guestCtx = await readGuest(req);
  const blocked = await guardMutation(req, guestCtx.guest.id);
  if (blocked) {
    return NextResponse.json({ ok: false, code: "rate-limited", message: blocked.message }, { status: blocked.status });
  }
  await tx(async (c) => {
    // No ON DELETE CASCADE between attempts and share_results — delete explicitly.
    await c.query(
      `DELETE FROM share_results WHERE attempt_id IN (SELECT id FROM attempts WHERE guest_id = $1)`,
      [guestCtx.guest.id],
    );
    await c.query("DELETE FROM collection_unlocks WHERE guest_id = $1", [guestCtx.guest.id]);
    await c.query("DELETE FROM attempts WHERE guest_id = $1", [guestCtx.guest.id]); // rounds cascade
    await c.query("DELETE FROM guests WHERE id = $1", [guestCtx.guest.id]);
    await recordEvent(c, "rarity", new Date().toISOString().slice(0, 10), "guest_data_reset", {});
  });
  const res = NextResponse.json({ ok: true, message: "Your data has been deleted." });
  res.cookies.set(config.guestCookie, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(0),
  });
  return res;
}
