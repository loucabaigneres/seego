import { describe, expect, it } from 'vitest';
import { FixedWindowLimiter, resolveClientIp } from './rateLimit.js';

const SECRET = 's'.repeat(32);

describe('FixedWindowLimiter', () => {
  it('allows up to max hits per window, per key', () => {
    let now = 0;
    const limiter = new FixedWindowLimiter(2, 60_000, () => now);
    expect(limiter.hit('a')).toBe(true);
    expect(limiter.hit('a')).toBe(true);
    expect(limiter.hit('a')).toBe(false);
    expect(limiter.hit('b')).toBe(true);

    now = 60_000;
    expect(limiter.hit('a')).toBe(true);
  });
});

describe('resolveClientIp', () => {
  const proxied = (secret: string, ip = '203.0.113.7') => ({
    ip: '76.76.21.21', // Vercel egress
    headers: { 'x-seego-proxy-secret': secret, 'x-seego-client-ip': ip },
  });

  it('uses the IP forwarded by the Vercel proxy when the secret matches', () => {
    expect(resolveClientIp(proxied(SECRET), SECRET)).toBe('203.0.113.7');
  });

  it('ignores the forwarded IP with a wrong secret or no configured secret', () => {
    expect(resolveClientIp(proxied('x'.repeat(32)), SECRET)).toBe('76.76.21.21');
    expect(resolveClientIp(proxied(SECRET), undefined)).toBe('76.76.21.21');
  });

  it('ignores a forwarded value that is not an IP', () => {
    expect(resolveClientIp(proxied(SECRET, 'not-an-ip'), SECRET)).toBe('76.76.21.21');
  });
});
