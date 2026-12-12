/** The URL without its `token` parameter, the secret of the password reset link. */
export function withoutToken(href: string): string {
  const url = new URL(href, window.location.origin);
  if (!url.searchParams.has('token')) return href;
  url.searchParams.delete('token');
  return url.href;
}
