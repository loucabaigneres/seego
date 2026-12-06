/**
 * Where a Sentry envelope received by our tunnel must be forwarded, or `null` to drop it.
 *
 * The envelope's first line is a JSON header holding the DSN of the project it is meant for.
 * Only DSNs on our own organization's ingest host are accepted: the tunnel must not relay
 * anything to anyone else.
 */
export function sentryTunnelTarget(envelope: string, allowedHost: string): string | null {
  const [headerLine = ''] = envelope.split('\n', 1);

  let dsn: URL;
  try {
    const header: unknown = JSON.parse(headerLine);
    if (typeof header !== 'object' || header === null || !('dsn' in header)) return null;
    if (typeof header.dsn !== 'string') return null;
    dsn = new URL(header.dsn);
  } catch {
    return null;
  }

  if (dsn.protocol !== 'https:' || dsn.host !== allowedHost) return null;

  // The DSN path ends with the numeric project id: https://<key>@<host>/<projectId>
  const projectId = dsn.pathname.split('/').filter(Boolean).pop();
  if (!projectId || !/^\d+$/.test(projectId)) return null;

  return `https://${dsn.host}/api/${projectId}/envelope/`;
}
