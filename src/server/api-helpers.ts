import { NextRequest } from "next/server";
import { ensureGuest, type Guest } from "./services/guests";
import { recordEvent } from "./services/analytics";
import { withClient } from "./db/client";
import { config } from "./env";
import { isSameOrigin, rateLimit } from "./http";
import { utcDate } from "@/domain/clock";

export type GuestContext = {
  guest: Guest;
  /** Set this cookie on the response when the guest was newly created. */
  cookieToSet?: { name: string; value: string; secure: boolean };
};

export async function readGuest(req: NextRequest): Promise<GuestContext> {
  const cookieToken = req.cookies.get(config.guestCookie)?.value;
  const guest = await ensureGuest(cookieToken);
  const secure = process.env.NODE_ENV === "production";
  return guest.isNew
    ? { guest, cookieToSet: { name: config.guestCookie, value: guest.token, secure } }
    : { guest };
}

/** Origin check + coarse rate limits for mutations. Returns null when allowed.
 *  429s are counted as anonymous analytics events (scope + route path only —
 *  never guest IDs or raw entries) so the thresholds can be tuned over time
 *  (QUESTIONS.md E.27). */
export async function guardMutation(req: NextRequest, guestId: string): Promise<{ status: number; message: string } | null> {
  if (!isSameOrigin(req)) return { status: 403, message: "Cross-origin submissions are not allowed." };
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const limited = async (scope: string) => {
    try {
      await withClient((c) =>
        recordEvent(c, "site", utcDate(new Date()), "rate_limited", { scope, path: req.nextUrl.pathname }),
      );
    } catch {
      // analytics must never break the API response
    }
  };
  if (!(await rateLimit(`guest:${guestId}`, 60, 60_000))) {
    await limited("guest");
    return { status: 429, message: "Too many requests. Try again shortly." };
  }
  if (!(await rateLimit(`ip:${ip}`, 300, 60_000))) {
    await limited("ip");
    return { status: 429, message: "Too many requests. Try again shortly." };
  }
  return null;
}

export const GAME_SLUGS = ["rarity"] as const; // Estimation is not released; hidden from navigation.
