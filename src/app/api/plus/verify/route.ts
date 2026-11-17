import { NextRequest, NextResponse } from "next/server";
import { readGuest } from "@/server/api-helpers";
import { billingConfigured, grantPlus, hasPlus } from "@/server/services/entitlements";

/**
 * Credits a completed checkout. Called by /plus/success with the session id
 * Stripe appended to the success URL. Idempotent: a session already credited
 * is a no-op (unique stripe_session_id). A guest may only credit a session
 * that was created for themselves (client_reference_id must match).
 */
export async function POST(req: NextRequest) {
  if (!billingConfigured()) {
    return NextResponse.json(
      { ok: false, code: "unconfigured", message: "Billing is not open yet." },
      { status: 503 },
    );
  }
  const guestCtx = await readGuest(req);
  const body = (await req.json().catch(() => ({}))) as { sessionId?: string };
  const sessionId = body.sessionId;
  if (!sessionId || typeof sessionId !== "string" || !/^cs_[A-Za-z0-9]+$/.test(sessionId)) {
    return NextResponse.json({ ok: false, code: "bad-session", message: "Missing checkout session." }, { status: 400 });
  }
  const key = process.env.STRIPE_SECRET_KEY!;
  const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { authorization: `Bearer ${key}` },
  });
  if (!res.ok) {
    return NextResponse.json({ ok: false, code: "stripe-error", message: "Couldn't verify the purchase." }, { status: 502 });
  }
  const session = (await res.json()) as {
    payment_status?: string;
    status?: string;
    mode?: string;
    subscription?: string;
    client_reference_id?: string;
    metadata?: { guest_id?: string };
  };
  const owner = session.client_reference_id ?? session.metadata?.guest_id;
  if (owner !== guestCtx.guest.id) {
    return NextResponse.json({ ok: false, code: "forbidden", message: "This session belongs to another guest." }, { status: 403 });
  }
  const paid = session.payment_status === "paid" || session.status === "complete";
  if (!paid) {
    return NextResponse.json({ ok: false, code: "unpaid", message: "The purchase hasn't completed yet." }, { status: 402 });
  }
  // One-time (mode=payment) purchases grant lifetime (expires_at NULL).
  // Subscriptions grant a rolling 35 days; renewal re-credits when the
  // guest revisits this verification (webhooks can replace this later).
  let days = 0;
  if (session.mode === "subscription" && session.subscription) {
    const subRes = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(session.subscription)}`, {
      headers: { authorization: `Bearer ${key}` },
    });
    if (!subRes.ok) {
      return NextResponse.json({ ok: false, code: "stripe-error", message: "Couldn't verify the purchase." }, { status: 502 });
    }
    const sub = (await subRes.json()) as { status?: string };
    if (sub.status !== "active" && sub.status !== "trialing") {
      return NextResponse.json({ ok: false, code: "inactive", message: "The subscription isn't active." }, { status: 402 });
    }
    days = 35;
  }
  const { granted } = await grantPlus(guestCtx.guest.id, { days, source: "stripe", sessionId });
  const plus = await hasPlus(guestCtx.guest.id);
  return NextResponse.json({ ok: true, granted, plus });
}
