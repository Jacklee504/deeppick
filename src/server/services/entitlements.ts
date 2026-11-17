/**
 * Deep Pick+ entitlements (freemium, round 10). Free guests keep the full
 * daily game, one unranked archive replay per date, the collection and
 * sharing. Plus adds unlimited archive practice and the stats dashboard.
 *
 * Entitlements are plain DB rows — no auth system exists in v1; granting is
 * via Stripe checkout (when configured) or the owner CLI. Fail-closed: any
 * check missing or errored means "no entitlement".
 */
import type { PoolClient } from "pg";
import { withClient } from "../db/client";

export type Entitlement = "plus";

const ACTIVE_SQL = `guest_id = $1 AND product = $2 AND active
  AND (expires_at IS NULL OR expires_at > now())`;

/** Check inside an existing transaction (uses the caller's client). */
export async function hasPlusTx(c: PoolClient, guestId: string): Promise<boolean> {
  try {
    const r = await c.query(`SELECT 1 FROM entitlements WHERE ${ACTIVE_SQL} LIMIT 1`, [guestId, "plus"]);
    return (r.rowCount ?? 0) > 0;
  } catch {
    return false; // fail-closed
  }
}

/** One-off check (opens its own client). */
export async function hasPlus(guestId: string): Promise<boolean> {
  return withClient(async (c) => hasPlusTx(c, guestId));
}

/** Grant (or extend) a Plus entitlement. Source: 'stripe' | 'manual' | 'comp'. */
export async function grantPlus(
  guestId: string,
  opts: { days?: number; source?: string; sessionId?: string } = {},
): Promise<{ granted: boolean; expiresAt: Date | null }> {
  const days = opts.days ?? 0;
  const expiresAt = days > 0 ? new Date(Date.now() + days * 86_400_000) : null;
  let granted = false;
  await withClient(async (c) => {
    const r = await c.query(
      `INSERT INTO entitlements (guest_id, product, active, source, expires_at, stripe_session_id)
       VALUES ($1, 'plus', true, $2,
               CASE WHEN $3::int > 0 THEN now() + ($3::int * interval '1 day') ELSE NULL END, $4)
       ON CONFLICT (guest_id, product) DO UPDATE
         SET active = true,
             source = EXCLUDED.source,
             stripe_session_id = COALESCE(entitlements.stripe_session_id, EXCLUDED.stripe_session_id),
             expires_at = CASE
               WHEN $3::int <= 0 THEN NULL                                          -- lifetime wins
               WHEN entitlements.expires_at IS NULL THEN entitlements.expires_at
               WHEN entitlements.expires_at > now() THEN entitlements.expires_at + ($3::int * interval '1 day')
               ELSE now() + ($3::int * interval '1 day')
             END
       -- Checkout idempotency: a session already credited is a no-op.
       WHERE $4::text IS NULL OR entitlements.stripe_session_id IS DISTINCT FROM $4::text`,
      [guestId, opts.source ?? "manual", days, opts.sessionId ?? null],
    );
    granted = (r.rowCount ?? 0) > 0;
  });
  return { granted, expiresAt };
}

export async function revokePlus(guestId: string): Promise<void> {
  await withClient(async (c) => {
    await c.query(`DELETE FROM entitlements WHERE guest_id = $1 AND product = 'plus'`, [guestId]);
  });
}

/** Is Stripe checkout configured for this deployment? */
export function billingConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PLUS_PRICE_ID);
}
