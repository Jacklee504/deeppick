-- 0003: answers-doc commitments 2 and 4 + A12.
-- 1. Release numbering: display_number is allocated once per published daily,
--    backed by a unique index. Unpublished (staged) puzzles carry NULL and do
--    not lock in a conflicting number.
ALTER TABLE puzzles ALTER COLUMN display_number DROP NOT NULL;
CREATE UNIQUE INDEX puzzles_display_number_unique
  ON puzzles (game_slug, display_number)
  WHERE display_number IS NOT NULL;
-- Archive-only marker for older insertions that never held a number of their
-- own sequence position (A9/E38 disposition: frozen published numbers).
ALTER TABLE puzzles ADD COLUMN IF NOT EXISTS backfill boolean NOT NULL DEFAULT false;
-- Content isolation (commitment 2): fixture/draft insertions (not approved,
-- not publishable) are marked so scheduled release-candidate content and
-- never-released drafts are distinguishable (leak scan, tooling).
ALTER TABLE puzzles ADD COLUMN IF NOT EXISTS fixture boolean NOT NULL DEFAULT false;
-- 2. Correction notes (E12): visible, dated note shown on affected recaps.
--    Stored at puzzle level — prompt revisions are immutable once published.
ALTER TABLE puzzles ADD COLUMN IF NOT EXISTS correction_note text;
ALTER TABLE puzzles ADD COLUMN IF NOT EXISTS correction_date date;
-- 3. Shared rate limiting within a deployment (A12/B3): fixed-window counters
--    in PostgreSQL so every instance counts toward the same limit.
CREATE TABLE IF NOT EXISTS rate_limit_counters (
  bucket_key   text NOT NULL,
  window_start timestamptz NOT NULL,
  hits         bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_key, window_start)
);
-- 4. Analytics retention (E23): granular events purge after 90 days; daily
--    rollups keep 12 months. Rollups are written by scripts/maintenance.ts.
CREATE TABLE IF NOT EXISTS analytics_daily_rollups (
  game_slug   text NOT NULL,
  utc_date    date NOT NULL,
  event       text NOT NULL,
  detail_key  text NOT NULL DEFAULT '',
  count       bigint NOT NULL,
  PRIMARY KEY (game_slug, utc_date, event, detail_key)
);

