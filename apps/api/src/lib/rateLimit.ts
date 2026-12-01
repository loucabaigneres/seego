import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

/** Message shown to the user (web and mobile display the API error message as is). */
export const RATE_LIMIT_MESSAGE = 'Trop de tentatives, réessaie dans une minute.';

/**
 * Headers set by the Vercel edge proxy (`apps/web/api/proxy.ts`, `apps/admin/api/proxy.ts`).
 * Behind that proxy, the API only sees Vercel's egress IP, so the proxy passes the real
 * client IP along, with a shared secret proving the header was not forged by the client.
 */
export const PROXY_SECRET_HEADER = 'x-seego-proxy-secret';
export const PROXY_CLIENT_IP_HEADER = 'x-seego-client-ip';

function sameSecret(received: string, expected: string): boolean {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Real client IP of a request. `ip` is Fastify's `request.ip`, already resolved from
 * X-Forwarded-For according to `trustProxy`. When the request comes through our Vercel
 * proxy (valid secret), the IP the proxy forwarded wins.
 */
export function resolveClientIp(
  request: { ip: string; headers: Record<string, string | string[] | undefined> },
  proxySecret: string | undefined,
): string {
  if (proxySecret) {
    const secret = firstHeader(request.headers[PROXY_SECRET_HEADER]);
    const forwarded = firstHeader(request.headers[PROXY_CLIENT_IP_HEADER])?.trim();
    if (secret && forwarded && isIP(forwarded) && sameSecret(secret, proxySecret)) {
      return forwarded;
    }
  }
  return request.ip;
}

/**
 * In-memory fixed-window counter. Enough while the API runs on a single instance;
 * move to a shared store (Redis) before running several.
 */
export class FixedWindowLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  private readonly max: number;
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(max: number, windowMs: number, now: () => number = Date.now) {
    this.max = max;
    this.windowMs = windowMs;
    this.now = now;
  }

  /** Counts one hit for `key`; returns false once `max` is exceeded in the current window. */
  hit(key: string): boolean {
    const now = this.now();
    let entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      if (this.hits.size >= 10_000) this.prune(now);
      entry = { count: 0, resetAt: now + this.windowMs };
      this.hits.set(key, entry);
    }
    entry.count += 1;
    return entry.count <= this.max;
  }

  private prune(now: number) {
    for (const [key, entry] of this.hits) {
      if (entry.resetAt <= now) this.hits.delete(key);
    }
  }
}
