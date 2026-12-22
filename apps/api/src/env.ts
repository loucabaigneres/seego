import 'dotenv/config';
import * as z from 'zod';

// Define strict schema for environment variables
const envSchema = z.object({
  // Node configuration
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number(),

  // Optional override of the reverse proxies trusted to set X-Forwarded-For (the rate limits are
  // keyed on the resulting client IP): "false" or a comma-separated list of addresses / CIDR
  // ranges. Unset = Render (10.0.0.0/8) + the one Cloudflare edge before it in production, loopback otherwise
  // (see lib/trustProxy.ts). Leave it unset unless the network in front of the API changes.
  TRUST_PROXY: z.string().optional(),

  // Database configuration
  DATABASE_URL: z.url(),

  // Better Auth configuration
  BETTER_AUTH_SECRET: z.string().min(10, 'BETTER_AUTH_SECRET must be at least 10 characters long'),
  BETTER_AUTH_URL: z.url(),

  // Google OAuth configuration
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),

  // Sign in with Apple. No defaults: a missing value must stop the API, not fail every Apple
  // sign-in silently. See "Sign in with Apple" in apps/api/README.md.
  // Services ID: client of the redirect flow (web, Android).
  APPLE_CLIENT_ID: z.string().min(1),
  // iOS bundle ID: audience of the identity tokens the native app sends.
  APPLE_APP_BUNDLE_IDENTIFIER: z.string().min(1),
  // Sign in with Apple key (.p8) that signs the client secret.
  APPLE_TEAM_ID: z.string().min(1),
  APPLE_KEY_ID: z.string().min(1),
  // Content of the .p8 file; line breaks may be written as `\n`.
  APPLE_PRIVATE_KEY: z.string().min(1),

  // Frontend URL configuration
  FRONTEND_URL: z.url().default('http://localhost:5173'),

  AI_MODEL: z
    .string()
    .regex(
      /^mistral:.+$/,
      'AI_MODEL must be a Mistral model, "mistral:model" (e.g., "mistral:mistral-small-2603")',
    )
    .default('mistral:mistral-small-2603'),
  MISTRAL_API_KEY: z.string().min(1).optional(),

  RESEND_API_KEY: z.string().startsWith('re_', 'RESEND_API_KEY must start with "re_"'),
  // Newsletter audience. Set only in production: when absent, waitlist leads are never pushed
  // to Resend contacts (staging and local addresses must stay out of the real audience) and
  // the admin campaign tools are disabled.
  RESEND_WAITLIST_SEGMENT_ID: z.uuid().optional(),
  // Newsletter mascot: shown in every newsletter ("Le mot de <name>") when both are set.
  // The image must be public over https (e.g. https://www.seego.fr/mascotte.png), square.
  MASCOT_NAME: z.string().trim().min(1).max(40).optional(),
  MASCOT_IMAGE_URL: z.url().startsWith('https://').optional(),
  // Signing secret of the Resend webhook pointing at POST /webhooks/resend (contact opt-outs).
  RESEND_WEBHOOK_SECRET: z
    .string()
    .startsWith('whsec_', 'RESEND_WEBHOOK_SECRET must start with "whsec_"')
    .optional(),

  // Signing secret of the Tally webhook pointing at POST /webhooks/tally (survey e-mails →
  // waitlist leads). When absent, the route answers 503.
  TALLY_SIGNING_SECRET: z.string().min(16).optional(),

  // Creator media storage (Cloudflare R2, S3 API): the API only signs upload URLs, files go
  // straight from the client to the bucket. Optional so the API starts without them; media
  // uploads then fail with a clear error. MEDIA_PUBLIC_URL is the bucket's public domain.
  S3_ENDPOINT: z.url().optional(),
  S3_BUCKET: z.string().min(1).optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  MEDIA_PUBLIC_URL: z.url().optional(),

  // Sentry error tracking. Optional: without a DSN the SDK is a no-op (local dev, tests).
  SENTRY_DSN: z.url().optional(),
  // production / staging: the same Docker image runs both, so NODE_ENV can't tell them apart.
  SENTRY_ENVIRONMENT: z.string().default('development'),
});

// Parse and validate environment variables
const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('❌ Error parsing environment variables:');
  // Show detailed error messages for each invalid variable
  console.error(JSON.stringify(z.treeifyError(parsedEnv.error), null, 2));
  process.exit(1); // Exit with error code if validation fails
}

// Export the validated environment variables
export const env = parsedEnv.data;
