/**
 * Reverse proxies allowed to tell the API who the client is (`X-Forwarded-For`).
 *
 * Production chain on Render: client -> Cloudflare -> Render load balancer (10.x) -> API.
 * Fastify (proxy-addr) starts from the socket peer and walks `X-Forwarded-For` from the right,
 * skipping every address that belongs to a trusted range; the first untrusted one is the client.
 * Trusting networks instead of counting hops means a hop added or removed by Render or
 * Cloudflare can neither make the IP spoofable nor make everyone share the load balancer's IP,
 * and an address a client forges in the header is never reached (it sits left of the real one).
 * (A numeric `trustProxy` is ignored since Fastify 5.12, so a list is also the supported form.)
 */

/** Render's private network (the load balancer reaches the service from there). */
export const RENDER_INTERNAL_RANGES = ['10.0.0.0/8'];

/**
 * Cloudflare's published ranges, https://www.cloudflare.com/ips-v4 and /ips-v6
 * (snapshot of 2026-12-15, rarely changes: refresh them when Cloudflare announces a change).
 */
export const CLOUDFLARE_RANGES = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
];

/** proxy-addr keyword: 127.0.0.0/8 and ::1. */
export const LOOPBACK = 'loopback';

/** Production: Render's network and Cloudflare. Loopback is not trusted: nothing legitimate sits there. */
export const PRODUCTION_TRUSTED_PROXIES = [...RENDER_INTERNAL_RANGES, ...CLOUDFLARE_RANGES];

/**
 * Development and tests: only a proxy on the same machine (e.g. a local reverse proxy) is
 * trusted, otherwise `request.ip` is the socket peer. Direct requests carry no
 * `X-Forwarded-For` anyway.
 */
export const LOCAL_TRUSTED_PROXIES = [LOOPBACK];

/**
 * Parses the `TRUST_PROXY` override: `false` (trust nobody) or a comma-separated list of
 * addresses / CIDR ranges (`loopback`, `10.0.0.0/8`, `2606:4700::/32`...).
 */
export function parseTrustProxy(value: string): false | string[] {
  const entries = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length === 0 || (entries.length === 1 && entries[0]!.toLowerCase() === 'false')) {
    return false;
  }
  return entries;
}

/** Value for Fastify's `trustProxy`: the explicit override if any, else the default for the environment. */
export function resolveTrustProxy(options: {
  nodeEnv: 'development' | 'production' | 'test';
  override?: string | undefined;
}): false | string[] {
  if (options.override !== undefined && options.override.trim() !== '') {
    return parseTrustProxy(options.override);
  }
  return options.nodeEnv === 'production' ? PRODUCTION_TRUSTED_PROXIES : LOCAL_TRUSTED_PROXIES;
}
