import * as z from 'zod';

const envSchema = z.object({
  VITE_API_URL: z.url(),
  // 'true' => passe par le proxy Vercel `/api/*` au lieu d'appeler VITE_API_URL en cross-site.
  VITE_USE_API_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),

  // Sentry is optional: without a DSN (local dev, previews) errors are not reported.
  VITE_SENTRY_DSN: z.url().optional(),
  // production / staging: Vercel builds both in production mode, so MODE can't tell them apart.
  VITE_SENTRY_ENVIRONMENT: z.string().default('development'),
});

const parsedEnv = envSchema.safeParse(import.meta.env);

if (!parsedEnv.success) {
  console.error('Error parsing environment variables:');
  console.error(JSON.stringify(z.treeifyError(parsedEnv.error), null, 2));
  throw new Error('Invalid environment variables.');
}

export const env = parsedEnv.data;
