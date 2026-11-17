import { NextRequest, NextResponse } from "next/server";
import { readGuest } from "@/server/api-helpers";
import { billingConfigured } from "@/server/services/entitlements";

/**
 * Creates a Stripe Checkout session and returns its hosted URL. Fail-closed:
 * without Stripe env keys this deployment answers 503 and the /plus page
 * shows the unconfigured state instead. The guest id travels as
 * client_reference_id so the success page can credit the right guest
 * without any account system.
 */
export async function POST(req: NextRequest) {
  const guestCtx = await readGuest(req);
  if (!billingConfigured()) {
    return NextResponse.json(
      { ok: false, code: "unconfigured", message: "Billing is not open yet." },
      { status: 503 },
    );
  }  const key = process.env.STRIPE_SECRET_KEY!;
  const price = process.env.STRIPE_PLUS_PRICE_ID!;
  const origin = req.nextUrl.origin;

  // One request to learn the price's billing type → checkout mode.
  const priceRes = await fetch(`https://api.stripe.com/v1/prices/${encodeURIComponent(price)}`, {
    headers: { authorization: `Bearer ${key}` },
  });
  if (!priceRes.ok) {
    return NextResponse.json(
      { ok: false, code: "stripe-config", message: "Billing is misconfigured. Try again later." },
      { status: 502 },
    );
  }
  const priceJson = (await priceRes.json()) as { type?: string };
  const mode = priceJson.type === "recurring" ? "subscription" : "payment";

  const body = new URLSearchParams({
    mode,
    "line_items[0][price]": price,
    "line_items[0][quantity]": "1",
    success_url: `${origin}/plus/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/plus`,
    client_reference_id: guestCtx.guest.id,
    "metadata[guest_id]": guestCtx.guest.id,
  });
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!res.ok) {
    return NextResponse.json(
      { ok: false, code: "stripe-error", message: "Couldn't start checkout. Try again." },
      { status: 502 },
    );
  }
  const session = (await res.json()) as { url?: string };
  const json = NextResponse.json({ ok: true, url: session.url });
  // Persist the guest identity so /plus/success (same browser) can verify.
  if (guestCtx.cookieToSet) {
    json.cookies.set(guestCtx.cookieToSet.name, guestCtx.cookieToSet.value, {
      httpOnly: true,
      sameSite: "lax",
      secure: guestCtx.cookieToSet.secure,
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return json;
}
