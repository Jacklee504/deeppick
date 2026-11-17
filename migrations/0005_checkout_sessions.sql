-- Checkout idempotency: a Stripe checkout session must be credited at most
-- once even if the success page is reloaded or re-verified.

ALTER TABLE entitlements ADD COLUMN IF NOT EXISTS stripe_session_id text;

CREATE UNIQUE INDEX IF NOT EXISTS entitlements_stripe_session_unique
  ON entitlements (stripe_session_id) WHERE stripe_session_id IS NOT NULL;
