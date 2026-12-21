CREATE TYPE "public"."creator_application_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."managed_role" AS ENUM('admin', 'creator');--> statement-breakpoint
CREATE TABLE "creator_application" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"handle" varchar(30) NOT NULL,
	"social_links" jsonb NOT NULL,
	"message" varchar(1000) NOT NULL,
	"status" "creator_application_status" DEFAULT 'pending' NOT NULL,
	"rejection_reason" varchar(500),
	"decided_by_user_id" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "creator_profile" (
	"user_id" text PRIMARY KEY NOT NULL,
	"handle" varchar(30) NOT NULL,
	"bio" varchar(300),
	"avatar_url" text,
	"social_links" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "creator_profile_handle_unique" UNIQUE("handle")
);
--> statement-breakpoint
ALTER TABLE "admin_role_events" ADD COLUMN "role" "managed_role" DEFAULT 'admin' NOT NULL;--> statement-breakpoint
ALTER TABLE "creator_application" ADD CONSTRAINT "creator_application_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creator_application" ADD CONSTRAINT "creator_application_decided_by_user_id_user_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creator_profile" ADD CONSTRAINT "creator_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "creator_application_one_pending_idx" ON "creator_application" USING btree ("user_id") WHERE status = 'pending';--> statement-breakpoint
CREATE INDEX "creator_application_created_at_idx" ON "creator_application" USING btree ("created_at");