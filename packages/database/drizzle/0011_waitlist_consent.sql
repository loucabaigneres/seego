ALTER TABLE "waitlist_leads" ADD COLUMN "consent_text" text;--> statement-breakpoint
ALTER TABLE "waitlist_leads" ADD COLUMN "consented_at" timestamp with time zone;