ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "declined_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "declined_by" text;--> statement-breakpoint
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "decline_reason" text;
