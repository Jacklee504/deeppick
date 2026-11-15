-- 0002_seed_games.sql — one website, one brand; two daily games.
-- Estimation is a working label and remains hidden (no launch date) until its
-- own handoff is implemented; Rarity launches when its first puzzle publishes.

INSERT INTO games (slug, display_name, rules_version, copy)
VALUES
  ('rarity', 'Rarity', '1', '{"ready": "Type a valid answer that few players will think of.", "start": "Start today''s Rarity"}'::jsonb),
  ('estimation', 'Estimation', '1', '{}'::jsonb)
ON CONFLICT (slug) DO NOTHING;
