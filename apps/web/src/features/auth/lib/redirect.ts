import { z } from 'zod';

/** Search params of the login/register pages: where to go once authenticated. */
export const authSearchSchema = z.object({
  redirect: z
    .string()
    // A backslash counts as a slash for browsers: `/\\evil.com` would leave the site.
    .refine(
      (val) => val.startsWith('/') && !val.startsWith('//') && !val.includes('\\'),
      'Redirection interne obligatoire',
    )
    .optional()
    .catch(undefined),
  /** Error code the API adds when a social sign-in fails and it sends the user back here. */
  error: z.string().optional().catch(undefined),
  /** The provider of that failed sign-in. */
  provider: z.enum(['apple', 'google']).optional().catch(undefined),
});
