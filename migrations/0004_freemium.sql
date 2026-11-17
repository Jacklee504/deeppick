-- Freemium ("Deep Pick+"): entitlement model and archive-practice policy.
--
-- Ruling change (owner, round 10): the archive single-replay rule (E.25)
-- becomes a FREE-tier rule. Plus supporters may replay any published date
-- freely; free guests keep exactly one unranked attempt per date, now
-- enforced in the application layer (with an advisory lock against races)
-- instead of a table-wide unique constraint.
--
-- The daily one-attempt-per-guest integrity rule (E.32) stays at the DB
-- level as a partial unique index.

ALTER TABLE attempts DROP CONSTRAINT attempts_guest_id_puzzle_id_mode_key;

CREATE UNIQUE INDEX attempts_daily_once_unique
  ON attempts (guest_id, puzzle_id) WHERE mode = 'daily';

-- Entitlements: one row per guest and product. `expires_at IS NULL` means
-- lifetime. `source` records how it was granted (stripe | manual | comp).
CREATE TABLE IF NOT EXISTS entitlements (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id    uuid NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  product     text NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  source      text NOT NULL DEFAULT 'manual',
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz,
  UNIQUE (guest_id, product)
);

CREATE INDEX IF NOT EXISTS entitlements_active_idx
  ON entitlements (guest_id) WHERE active;
