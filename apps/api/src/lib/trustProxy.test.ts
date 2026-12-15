import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';

import {
  LOCAL_TRUSTED_PROXIES,
  PRODUCTION_TRUSTED_PROXIES,
  parseTrustProxy,
  resolveTrustProxy,
} from './trustProxy.js';

async function clientIp(
  trustProxy: false | string[],
  options: { remoteAddress: string; forwardedFor?: string },
) {
  const server = Fastify({ trustProxy });
  server.get('/ip', async (request) => ({ ip: request.ip }));
  const response = await server.inject({
    url: '/ip',
    remoteAddress: options.remoteAddress,
    headers: options.forwardedFor ? { 'x-forwarded-for': options.forwardedFor } : {},
  });
  return response.json<{ ip: string }>().ip;
}

const production = (options: { remoteAddress: string; forwardedFor?: string }) =>
  clientIp(PRODUCTION_TRUSTED_PROXIES, options);

const CLIENT = '203.0.113.7';

describe('production trusted proxies (Cloudflare + Render)', () => {
  it('reads the real client behind Cloudflare and the Render load balancer', async () => {
    // client -> Cloudflare (172.69.x) -> Render LB (10.x) -> API
    expect(
      await production({ remoteAddress: '10.201.4.9', forwardedFor: `${CLIENT}, 172.69.10.20` }),
    ).toBe(CLIENT);
  });

  it('keeps working if Render adds an internal hop', async () => {
    expect(
      await production({
        remoteAddress: '10.201.4.9',
        forwardedFor: `${CLIENT}, 172.69.10.20, 10.5.5.5`,
      }),
    ).toBe(CLIENT);
  });

  it('keeps working without Cloudflare in front (Render only)', async () => {
    expect(await production({ remoteAddress: '10.201.4.9', forwardedFor: CLIENT })).toBe(CLIENT);
  });

  it('supports Cloudflare IPv6 edges and IPv4-mapped peers', async () => {
    expect(
      await production({
        remoteAddress: '::ffff:10.201.4.9',
        forwardedFor: `${CLIENT}, 2606:4700:10::6814:1`,
      }),
    ).toBe(CLIENT);
  });

  it('reads an IPv6 client', async () => {
    expect(
      await production({
        remoteAddress: '10.201.4.9',
        forwardedFor: '2001:db8::7, 172.69.10.20',
      }),
    ).toBe('2001:db8::7');
  });

  it('ignores addresses forged by the client in X-Forwarded-For', async () => {
    // The client sends "1.2.3.4"; Cloudflare appends the real client, Render the Cloudflare edge.
    expect(
      await production({
        remoteAddress: '10.201.4.9',
        forwardedFor: `1.2.3.4, 10.0.0.1, ${CLIENT}, 172.69.10.20`,
      }),
    ).toBe(CLIENT);
  });

  it('does not let a forged trusted address hide the real client', async () => {
    // Forging a Cloudflare or private address only adds trusted entries left of the real client.
    expect(
      await production({
        remoteAddress: '10.201.4.9',
        forwardedFor: `1.2.3.4, 173.245.48.1, ${CLIENT}, 172.69.10.20`,
      }),
    ).toBe(CLIENT);
  });

  it('uses the socket address when the request does not come from a trusted proxy', async () => {
    // Direct hit on the API from the internet: X-Forwarded-For is entirely client-controlled.
    expect(await production({ remoteAddress: '198.51.100.9', forwardedFor: '1.2.3.4' })).toBe(
      '198.51.100.9',
    );
  });

  it('uses the socket address for a direct request without X-Forwarded-For', async () => {
    expect(await production({ remoteAddress: '198.51.100.9' })).toBe('198.51.100.9');
  });

  it('does not trust loopback in production', async () => {
    expect(await production({ remoteAddress: '127.0.0.1', forwardedFor: '1.2.3.4' })).toBe(
      '127.0.0.1',
    );
  });
});

describe('local trusted proxies (development, tests)', () => {
  it('returns the socket address when nothing proxies the request', async () => {
    expect(await clientIp(LOCAL_TRUSTED_PROXIES, { remoteAddress: '127.0.0.1' })).toBe('127.0.0.1');
  });

  it('reads X-Forwarded-For from a proxy on the same machine only', async () => {
    expect(
      await clientIp(LOCAL_TRUSTED_PROXIES, { remoteAddress: '127.0.0.1', forwardedFor: CLIENT }),
    ).toBe(CLIENT);
    expect(
      await clientIp(LOCAL_TRUSTED_PROXIES, {
        remoteAddress: '192.168.1.20',
        forwardedFor: '1.2.3.4',
      }),
    ).toBe('192.168.1.20');
  });
});

describe('resolveTrustProxy / parseTrustProxy', () => {
  it('defaults to Render + Cloudflare in production and loopback elsewhere', () => {
    expect(resolveTrustProxy({ nodeEnv: 'production' })).toBe(PRODUCTION_TRUSTED_PROXIES);
    expect(resolveTrustProxy({ nodeEnv: 'development' })).toBe(LOCAL_TRUSTED_PROXIES);
    expect(resolveTrustProxy({ nodeEnv: 'test', override: '  ' })).toBe(LOCAL_TRUSTED_PROXIES);
  });

  it('lets TRUST_PROXY override the defaults', () => {
    expect(resolveTrustProxy({ nodeEnv: 'production', override: 'false' })).toBe(false);
    expect(parseTrustProxy('FALSE')).toBe(false);
    expect(parseTrustProxy('10.0.0.0/8, 2606:4700::/32')).toEqual(['10.0.0.0/8', '2606:4700::/32']);
  });

  it('applies an override end to end', async () => {
    const trustProxy = parseTrustProxy('10.0.0.0/8');
    expect(
      await clientIp(trustProxy, { remoteAddress: '10.1.1.1', forwardedFor: '1.2.3.4, ' + CLIENT }),
    ).toBe(CLIENT);
  });
});
