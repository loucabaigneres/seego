import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';

import {
  LOCAL_TRUSTED_PROXIES,
  type TrustProxy,
  parseTrustProxy,
  productionTrustProxy,
  resolveTrustProxy,
} from './trustProxy.js';

async function clientIp(
  trustProxy: TrustProxy,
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
  clientIp(productionTrustProxy(), options);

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

  it('does not let a Cloudflare Worker choose the client IP', async () => {
    // A Worker (anyone can deploy one) calls the API: its egress address is a Cloudflare one,
    // and it forges X-Forwarded-For. Only the edge before Render is skipped, so the Worker's
    // own address is the client, whatever it puts in the header.
    for (const forged of ['1.2.3.4', '5.6.7.8', '9.9.9.9']) {
      expect(
        await production({
          remoteAddress: '10.201.4.9',
          forwardedFor: `${forged}, 2a06:98c0:3600::103, 172.69.10.20`,
        }),
      ).toBe('2a06:98c0:3600::103');
    }
  });

  it('trusts a single Cloudflare edge even behind several Render hops', async () => {
    expect(
      await production({
        remoteAddress: '10.201.4.9',
        forwardedFor: `1.2.3.4, 104.16.0.1, ${CLIENT}, 172.69.10.20, 10.5.5.5`,
      }),
    ).toBe(CLIENT);
  });

  it('resets its state between requests', async () => {
    const trustProxy = productionTrustProxy();
    const server = Fastify({ trustProxy });
    server.get('/ip', async (request) => ({ ip: request.ip, ips: request.ips }));
    const ask = (forwardedFor: string) =>
      server
        .inject({
          url: '/ip',
          remoteAddress: '10.201.4.9',
          headers: { 'x-forwarded-for': forwardedFor },
        })
        .then((response) => response.json<{ ip: string }>().ip);
    expect(await ask('1.2.3.4, 2a06:98c0:3600::103, 172.69.10.20')).toBe('2a06:98c0:3600::103');
    expect(await ask(`${CLIENT}, 172.69.10.20`)).toBe(CLIENT);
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
    expect(resolveTrustProxy({ nodeEnv: 'production' })).toBeTypeOf('function');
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
