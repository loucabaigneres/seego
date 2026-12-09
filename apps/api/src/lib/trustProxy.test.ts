import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';

import { trustProxyHops } from './trustProxy.js';

async function clientIp(hops: number, forwardedFor: string) {
  const server = Fastify({ trustProxy: trustProxyHops(hops) });
  server.get('/ip', async (request) => ({ ip: request.ip }));
  const response = await server.inject({
    url: '/ip',
    headers: { 'x-forwarded-for': forwardedFor },
  });
  return response.json<{ ip: string }>().ip;
}

describe('trustProxyHops', () => {
  it('trusts no proxy with 0 hops: the socket peer is the client', async () => {
    expect(trustProxyHops(0)).toBe(false);
    expect(await clientIp(0, '203.0.113.7')).toBe('127.0.0.1');
  });

  it('reads the client IP one hop from the right behind one proxy', async () => {
    expect(await clientIp(1, '203.0.113.7')).toBe('203.0.113.7');
  });

  it('ignores addresses a client prepends to X-Forwarded-For', async () => {
    // The client forges "1.2.3.4"; the load balancer appends the real address.
    expect(await clientIp(1, '1.2.3.4, 203.0.113.7')).toBe('203.0.113.7');
  });

  it('walks two hops behind two proxies', async () => {
    expect(await clientIp(2, '1.2.3.4, 203.0.113.7, 10.0.0.2')).toBe('203.0.113.7');
  });
});
