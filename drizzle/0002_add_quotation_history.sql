ALTER TABLE "quotations"
  ADD COLUMN IF NOT EXISTS "history" jsonb NOT NULL DEFAULT '[]'::jsonb;
