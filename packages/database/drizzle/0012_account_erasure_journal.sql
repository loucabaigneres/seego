CREATE SCHEMA "privacy";
--> statement-breakpoint
CREATE TABLE "privacy"."account_erasure" (
	"user_id" text PRIMARY KEY NOT NULL,
	"erased_at" timestamp with time zone DEFAULT now() NOT NULL
);
