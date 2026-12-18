// Validated by hand rather than with zod: the schema only checks three variables, and zod alone
// weighed ~20 kB gzip in the main bundle.
const { VITE_API_URL, VITE_POSTHOG_KEY, VITE_POSTHOG_HOST } = import.meta.env;

const isUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
};

const errors: string[] = [];
if (!isUrl(VITE_API_URL)) errors.push('VITE_API_URL must be a URL');
if (VITE_POSTHOG_HOST !== undefined && !isUrl(VITE_POSTHOG_HOST)) {
  errors.push('VITE_POSTHOG_HOST must be a URL');
}

if (errors.length > 0) {
  console.error('❌ Error parsing environment variables:', errors);
  throw new Error('Invalid environment variables.');
}

export const env = {
  VITE_API_URL: VITE_API_URL as string,
  // PostHog is optional: without a key (local dev, previews without secrets) tracking is simply off.
  VITE_POSTHOG_KEY: (VITE_POSTHOG_KEY as string | undefined) || undefined,
  VITE_POSTHOG_HOST: (VITE_POSTHOG_HOST as string | undefined) || 'https://eu.i.posthog.com',
};
