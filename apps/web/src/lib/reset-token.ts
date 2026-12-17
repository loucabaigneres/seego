/**
 * The URL without its `token` parameter: the secret of the password reset link
 * (`/reset-password?token=…`), which must never reach Vercel Analytics or PostHog replays.
 * PostHog events mask it on their own (`custom_personal_data_properties`).
 */
export function withoutResetToken(href: string): string {
  const url = new URL(href, window.location.origin);
  if (!url.searchParams.has('token')) return href;
  url.searchParams.delete('token');
  return url.href;
}
