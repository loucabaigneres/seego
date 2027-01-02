CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
ALTER TABLE "creator_trip" ADD COLUMN "like_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "creator_trip" ADD COLUMN "copy_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "creator_trip" ADD CONSTRAINT "creator_trip_counts_check" CHECK ("creator_trip"."like_count" >= 0 AND "creator_trip"."copy_count" >= 0);