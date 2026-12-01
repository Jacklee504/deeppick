ALTER TABLE prompt_answers ADD COLUMN editorial_review jsonb;

ALTER TABLE content_reports
  ADD COLUMN kind text NOT NULL DEFAULT 'other'
    CHECK (kind IN ('missing_answer', 'wrong_match', 'other')),
  ADD COLUMN matched_answer text;
