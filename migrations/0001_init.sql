-- 0001_init.sql — shared contract for the daily games website (Rarity first).
-- Dates are UTC calendar dates; timestamps are timezone-aware UTC.

CREATE TABLE games (
  slug            text PRIMARY KEY,
  display_name    text NOT NULL,
  launch_date     date,            -- NULL means not released / hidden from navigation
  disabled        boolean NOT NULL DEFAULT false,
  rules_version   text NOT NULL,
  copy            jsonb NOT NULL DEFAULT '{}'::jsonb, -- configurable UI copy & labels
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE guests (
  id           uuid PRIMARY KEY,
  token_hash   text NOT NULL UNIQUE,   -- sha256 of the opaque guest cookie value
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE prompt_revisions (
  id              uuid PRIMARY KEY,              -- immutable revision ID
  prompt_id       uuid NOT NULL,                 -- stable prompt ID
  game_slug       text NOT NULL REFERENCES games(slug),
  revision        integer NOT NULL,
  category        text NOT NULL,                 -- one primary category
  prompt_text     text NOT NULL,
  scope_note      text NOT NULL,                 -- public scope / unit, always visible
  media           jsonb,                         -- optional media metadata
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (prompt_id, revision)
);

-- Private answer bank per revision. Public projections never expose this table.
CREATE TABLE prompt_answers (
  id              uuid PRIMARY KEY,
  revision_id     uuid NOT NULL REFERENCES prompt_revisions(id),
  entity_id       uuid NOT NULL,                 -- stable across puzzles & revisions
  canonical_name  text NOT NULL,                 -- intended typography / display label
  tier            text NOT NULL CHECK (tier IN ('common','uncommon','rare','deep_cut','top_find')),
  explanation     text,                          -- short supported fact
  sources         jsonb NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE (revision_id, entity_id)
);

CREATE TABLE prompt_answer_aliases (
  answer_id       uuid NOT NULL REFERENCES prompt_answers(id) ON DELETE CASCADE,
  alias           text NOT NULL,                 -- display typography
  normalized_key  text NOT NULL,                 -- deterministic lookup key
  PRIMARY KEY (answer_id, alias)
);
CREATE INDEX prompt_answer_aliases_by_key ON prompt_answer_aliases (normalized_key);
-- canonical names are also lookup keys; enforced in the importer (see validation).

CREATE TABLE puzzles (
  id                uuid PRIMARY KEY,
  game_slug         text NOT NULL REFERENCES games(slug),
  utc_date          date NOT NULL,
  display_number    integer NOT NULL,
  theme_tag         text,
  theme_subtitle    text,
  content_revision  integer NOT NULL,
  rules_version     text NOT NULL,
  status            text NOT NULL DEFAULT 'scheduled'
                      CHECK (status IN ('scheduled','published','unavailable')),
  prompt_ids        uuid[] NOT NULL,             -- ordered list of exactly 5 revision IDs
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_slug, utc_date),
  CHECK (jsonb_array_length(to_jsonb(prompt_ids)) = 5)
);

CREATE TABLE attempts (
  id                uuid PRIMARY KEY,
  guest_id          uuid NOT NULL REFERENCES guests(id),
  puzzle_id         uuid NOT NULL REFERENCES puzzles(id),
  mode              text NOT NULL CHECK (mode IN ('daily','archive')),
  state             text NOT NULL DEFAULT 'active'
                      CHECK (state IN ('active','completed','expired','incomplete')),
  current_ordinal   integer NOT NULL DEFAULT 1,
  started_at        timestamptz NOT NULL DEFAULT now(),
  completed_at      timestamptz,
  daily_expires_at  timestamptz,                 -- ranked daily finish deadline
  score             integer NOT NULL DEFAULT 0,
  request_id        text,                        -- idempotency of finalize/advance
  UNIQUE (guest_id, puzzle_id, mode)
);

CREATE TABLE attempt_rounds (
  attempt_id         uuid NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  ordinal            integer NOT NULL,
  revision_id        uuid NOT NULL REFERENCES prompt_revisions(id),
  opened_at          timestamptz,
  deadline_at        timestamptz,                 -- 25s server deadline once armed
  outcome            text CHECK (outcome IN ('correct','pass','timeout','unrecognised') OR outcome IS NULL),
  submitted_value    text,                        -- canonical label or raw text for misses
  submitted_key      text,                        -- normalized key of the submission
  answer_id          uuid REFERENCES prompt_answers(id),
  points             integer,
  resolved_at        timestamptz,
  unrecognized_count integer NOT NULL DEFAULT 0,  -- max 3 nonempty rejected entries
  suggestion_count   integer NOT NULL DEFAULT 0,  -- max 2 typo-confirm prompts
  last_request_id    text,
  outcome_payload    jsonb,                       -- stored canonical outcome for exact retries
  PRIMARY KEY (attempt_id, ordinal)
);

CREATE TABLE share_results (
  token        text PRIMARY KEY,                   -- opaque, random, unguessable
  attempt_id   uuid NOT NULL REFERENCES attempts(id),
  comparison   boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  revoked_at   timestamptz
);

CREATE TABLE collection_unlocks (
  guest_id           uuid NOT NULL REFERENCES guests(id),
  entity_id          uuid NOT NULL,                -- stable answer entity
  first_unlocked_at  timestamptz NOT NULL,
  best_tier          text NOT NULL CHECK (best_tier IN ('deep_cut','top_find')),
  find_count         integer NOT NULL DEFAULT 1,
  source_attempt_id  uuid NOT NULL REFERENCES attempts(id),
  source_revision_id uuid NOT NULL REFERENCES prompt_revisions(id),
  source_canonical   text NOT NULL,
  source_prompt      text NOT NULL,
  source_fact        text,
  PRIMARY KEY (guest_id, entity_id)
);
-- best_tier: only Deep cut and Top find answers unlock collection cards.

CREATE TABLE content_reports (
  id               uuid PRIMARY KEY,
  revision_id      uuid NOT NULL REFERENCES prompt_revisions(id),
  proposed_answer  text NOT NULL,
  reason           text NOT NULL,
  supporting_url   text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  status           text NOT NULL DEFAULT 'new'
                     CHECK (status IN ('new','reviewed','accepted','rejected'))
);

-- Minimal internal analytics. Individual guest IDs and raw invalid entries never stored.
CREATE TABLE analytics_events (
  id          bigserial PRIMARY KEY,
  game_slug   text NOT NULL,
  utc_date    date NOT NULL,
  event       text NOT NULL,
  detail      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX analytics_events_by_date ON analytics_events (game_slug, utc_date, event);
