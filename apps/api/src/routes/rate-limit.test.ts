import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';

// CI has no .env: env.ts would exit on import.
vi.mock('../env.js', () => ({ env: { NODE_ENV: 'test' } }));

const { registerRateLimit } = await import('./rate-limit.js');
const { RATE_LIMIT_MESSAGE } = await import('../lib/rateLimit.js');

const SECRET = 's'.repeat(32);

async function buildServer() {
  const server = Fastify({ trustProxy: 1 });
  await registerRateLimit(server, { max: 2, proxySecret: SECRET });
  server.get('/health', async () => ({ status: 'ok' }));
  server.post('/webhooks/resend', async () => ({ ok: true }));
  server.get('/trpc/feed', async () => ({ result: {} }));
  return server;
}

const fromIp = (ip: string) => ({ 'x-forwarded-for': ip });

describe('global rate limit', () => {
  it('answers 429 with a tRPC-shaped French error past the limit', async () => {
    const server = await buildServer();
    for (let i = 0; i < 2; i++) {
      const ok = await server.inject({ url: '/trpc/feed', headers: fromIp('198.51.100.1') });
      expect(ok.statusCode).toBe(200);
    }
    const res = await server.inject({ url: '/trpc/feed', headers: fromIp('198.51.100.1') });
    expect(res.statusCode).toBe(429);
    expect(res.json().error).toMatchObject({
      message: RATE_LIMIT_MESSAGE,
      data: { code: 'TOO_MANY_REQUESTS', httpStatus: 429 },
    });
  });

  it('keeps a separate counter per client IP, including behind the Vercel proxy', async () => {
    const server = await buildServer();
    const viaProxy = (ip: string) => ({
      ...fromIp('76.76.21.21'),
      'x-seego-proxy-secret': SECRET,
      'x-seego-client-ip': ip,
    });
    for (let i = 0; i < 2; i++) {
      await server.inject({ url: '/trpc/feed', headers: viaProxy('203.0.113.1') });
    }
    const blocked = await server.inject({ url: '/trpc/feed', headers: viaProxy('203.0.113.1') });
    const other = await server.inject({ url: '/trpc/feed', headers: viaProxy('203.0.113.2') });
    expect(blocked.statusCode).toBe(429);
    expect(other.statusCode).toBe(200);
  });

  it('never limits /health nor the webhooks', async () => {
    const server = await buildServer();
    for (let i = 0; i < 5; i++) {
      expect(
        (await server.inject({ url: '/health', headers: fromIp('198.51.100.9') })).statusCode,
      ).toBe(200);
      const hook = await server.inject({
        method: 'POST',
        url: '/webhooks/resend',
        headers: fromIp('198.51.100.9'),
      });
      expect(hook.statusCode).toBe(200);
    }
  });
});
