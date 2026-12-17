CREATE TABLE "newsletter_broadcasts" (
	"broadcast_id" text PRIMARY KEY NOT NULL,
	"template_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "newsletter_polls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"question" text NOT NULL,
	"options" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "newsletter_votes" (
	"poll_id" uuid NOT NULL,
	"email" text NOT NULL,
	"option_key" text NOT NULL,
	"voted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "newsletter_votes_poll_id_email_pk" PRIMARY KEY("poll_id","email")
);
--> statement-breakpoint
CREATE TABLE "waitlist_referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referrer_lead_id" uuid NOT NULL,
	"referred_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "waitlist_referrals_referred_user_id_unique" UNIQUE("referred_user_id")
);
--> statement-breakpoint
ALTER TABLE "waitlist_leads" ADD COLUMN "referral_code" varchar(16) DEFAULT substr(md5(random()::text), 1, 8) NOT NULL;--> statement-breakpoint
ALTER TABLE "newsletter_votes" ADD CONSTRAINT "newsletter_votes_poll_id_newsletter_polls_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."newsletter_polls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_referrals" ADD CONSTRAINT "waitlist_referrals_referrer_lead_id_waitlist_leads_id_fk" FOREIGN KEY ("referrer_lead_id") REFERENCES "public"."waitlist_leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_referrals" ADD CONSTRAINT "waitlist_referrals_referred_user_id_user_id_fk" FOREIGN KEY ("referred_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "waitlist_referrals_referrer_idx" ON "waitlist_referrals" USING btree ("referrer_lead_id");--> statement-breakpoint
ALTER TABLE "waitlist_leads" ADD CONSTRAINT "waitlist_leads_referral_code_unique" UNIQUE("referral_code");