import * as z from 'zod';

// Define strict schema for environment variables
const envSchema = z.object({
  // Paths are appended to it (`/trpc`, `/sentry-tunnel`): a trailing slash set in Vercel would
  // produce `//trpc` and 404s, so it is stripped.
  VITE_API_URL: z.url().transform((url) => url.replace(/\/+$/, '')),
  // PostHog is optional: without a key (local dev, previews without secrets) tracking is simply off.
  VITE_POSTHOG_KEY: z.string().optional(),
  // Same-origin reverse proxy (rewrites in vercel.json) so ad blockers don't drop the events;
  // a neutral path because filter lists already know /ingest. An absolute URL still works.
  VITE_POSTHOG_HOST: z.string().min(1).default('/sg-x7k'),

  // Sentry is optional too: without a DSN (local dev, previews) errors are not reported.
  VITE_SENTRY_DSN: z.url().optional(),
  // production / staging: Vercel builds both in production mode, so MODE can't tell them apart.
  VITE_SENTRY_ENVIRONMENT: z.string().default('development'),
});

// Parse and validate environment variables
const parsedEnv = envSchema.safeParse(import.meta.env);

if (!parsedEnv.success) {
  console.error('❌ Error parsing environment variables:');
  // Show detailed error messages for each invalid variable
  console.error(JSON.stringify(z.treeifyError(parsedEnv.error), null, 2));
  throw new Error('Invalid environment variables.');
}

// Export the validated environment variables
export const env = parsedEnv.data;
