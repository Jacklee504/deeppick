import { NextRequest, NextResponse } from "next/server";
import { readGuest } from "@/server/api-helpers";
import { listCollection } from "@/server/services/collection";

/** The collection is private to the guest. */
export async function GET(req: NextRequest) {
  const guestCtx = await readGuest(req);
  const items = await listCollection(guestCtx.guest.id);
  const res = NextResponse.json({ ok: true, items });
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
