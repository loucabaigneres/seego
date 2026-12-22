CREATE TYPE "public"."creator_media_status" AS ENUM('pending', 'ready');--> statement-breakpoint
CREATE TYPE "public"."creator_media_type" AS ENUM('photo', 'video');--> statement-breakpoint
CREATE TYPE "public"."creator_trip_link_type" AS ENUM('google_maps', 'booking', 'reservation', 'website');--> statement-breakpoint
CREATE TYPE "public"."creator_trip_status" AS ENUM('draft', 'published', 'unpublished');--> statement-breakpoint
CREATE TYPE "public"."creator_trip_stop_type" AS ENUM('restaurant', 'hotel', 'activity', 'other');--> statement-breakpoint
CREATE TABLE "creator_trip" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creator_id" text NOT NULL,
	"title" varchar(120),
	"country" text,
	"region" text,
	"duration_days" smallint DEFAULT 1 NOT NULL,
	"budget_per_person_cents" integer,
	"best_period" varchar(60),
	"transports" text[] DEFAULT '{}'::text[] NOT NULL,
	"features" text[] DEFAULT '{}'::text[] NOT NULL,
	"features_note" varchar(200),
	"short_description" varchar(200),
	"price_cents" integer,
	"status" "creator_trip_status" DEFAULT 'draft' NOT NULL,
	"draft_step" smallint DEFAULT 1 NOT NULL,
	"first_published_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"unpublished_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "creator_trip_duration_check" CHECK ("creator_trip"."duration_days" BETWEEN 1 AND 30),
	CONSTRAINT "creator_trip_draft_step_check" CHECK ("creator_trip"."draft_step" BETWEEN 1 AND 5),
	CONSTRAINT "creator_trip_budget_check" CHECK ("creator_trip"."budget_per_person_cents" >= 0),
	CONSTRAINT "creator_trip_price_check" CHECK ("creator_trip"."price_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "creator_trip_day" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"day_number" smallint NOT NULL,
	"title" varchar(80),
	"is_free" boolean DEFAULT false NOT NULL,
	CONSTRAINT "creator_trip_day_number_unique" UNIQUE("trip_id","day_number"),
	CONSTRAINT "creator_trip_day_number_check" CHECK ("creator_trip_day"."day_number" >= 1)
);
--> statement-breakpoint
CREATE TABLE "creator_trip_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stop_id" uuid NOT NULL,
	"url" text NOT NULL,
	"type" "creator_trip_link_type" NOT NULL,
	"is_affiliate" boolean DEFAULT false NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "creator_trip_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"object_key" text NOT NULL,
	"provider" text DEFAULT 'r2' NOT NULL,
	"type" "creator_media_type" NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"is_cover" boolean DEFAULT false NOT NULL,
	"duration_ms" integer,
	"width" integer,
	"height" integer,
	"size_bytes" integer,
	"status" "creator_media_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "creator_trip_media_object_key_unique" UNIQUE("object_key")
);
--> statement-breakpoint
CREATE TABLE "creator_trip_stop" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"day_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"type" "creator_trip_stop_type" NOT NULL,
	"place_id" uuid NOT NULL,
	"start_time" time,
	"duration_min" integer,
	"price_cents" integer,
	"tip" varchar(1000),
	"features" text[] DEFAULT '{}'::text[] NOT NULL,
	"photo_media_id" uuid,
	CONSTRAINT "creator_trip_stop_position_unique" UNIQUE("day_id","position"),
	CONSTRAINT "creator_trip_stop_price_check" CHECK ("creator_trip_stop"."price_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "creator_trip" ADD CONSTRAINT "creator_trip_creator_id_creator_profile_user_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."creator_profile"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creator_trip_day" ADD CONSTRAINT "creator_trip_day_trip_id_creator_trip_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."creator_trip"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creator_trip_link" ADD CONSTRAINT "creator_trip_link_stop_id_creator_trip_stop_id_fk" FOREIGN KEY ("stop_id") REFERENCES "public"."creator_trip_stop"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creator_trip_media" ADD CONSTRAINT "creator_trip_media_trip_id_creator_trip_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."creator_trip"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creator_trip_stop" ADD CONSTRAINT "creator_trip_stop_day_id_creator_trip_day_id_fk" FOREIGN KEY ("day_id") REFERENCES "public"."creator_trip_day"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creator_trip_stop" ADD CONSTRAINT "creator_trip_stop_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creator_trip_stop" ADD CONSTRAINT "creator_trip_stop_photo_media_id_creator_trip_media_id_fk" FOREIGN KEY ("photo_media_id") REFERENCES "public"."creator_trip_media"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "creator_trip_creator_idx" ON "creator_trip" USING btree ("creator_id","updated_at" DESC NULLS LAST) WHERE "creator_trip"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "creator_trip_published_idx" ON "creator_trip" USING btree ("status","published_at" DESC NULLS LAST) WHERE "creator_trip"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "creator_trip_link_stop_idx" ON "creator_trip_link" USING btree ("stop_id");--> statement-breakpoint
CREATE INDEX "creator_trip_media_trip_idx" ON "creator_trip_media" USING btree ("trip_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "creator_trip_media_one_cover_idx" ON "creator_trip_media" USING btree ("trip_id") WHERE "creator_trip_media"."is_cover";--> statement-breakpoint
CREATE INDEX "creator_trip_stop_place_idx" ON "creator_trip_stop" USING btree ("place_id");