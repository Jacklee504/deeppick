-- 0006: ranked audience lookups.
--
-- Round reveals and recaps count completed ranked digs for one puzzle round.
-- Prompt revisions may be reused across dates, so the lookup starts from the
-- puzzle's completed daily attempts; this partial index keeps that path cheap
-- on the timed resolve request without touching archive or active runs.
CREATE INDEX IF NOT EXISTS attempts_daily_completed_puzzle_idx
  ON attempts (puzzle_id)
  WHERE mode = 'daily' AND state = 'completed';
