import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createTRPCRouter, protectedProcedure, publicProcedure } from './init.js';

const router = createTRPCRouter({
  echo: publicProcedure
    .input(
      z.object({ title: z.string().min(1, 'Le titre ne peut pas être vide.'), count: z.number() }),
    )
    .mutation(({ input }) => input),
  ping: publicProcedure.query(() => 'pong'),
  privatePing: protectedProcedure.query(() => 'pong'),
});

async function errorMessage(input: unknown): Promise<string> {
  const response = await fetchRequestHandler({
    endpoint: '/trpc',
    req: new Request('http://localhost/trpc/echo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    }),
    router,
    createContext: () => ({}) as never,
  });
  const body = (await response.json()) as { error: { message: string } };
  return body.error.message;
}

describe('errorFormatter', () => {
  it("sends the schema's own message instead of Zod's JSON", async () => {
    expect(await errorMessage({ title: '', count: 1 })).toBe('Le titre ne peut pas être vide.');
  });

  it('sends Zod built-in messages in French', async () => {
    const message = await errorMessage({ title: 'ok', count: 'x' });
    expect(message).not.toMatch(/^\[|Invalid input/);
    expect(message).toMatch(/attendu/i);
  });
});

describe('outdated mobile app', () => {
  async function call(path: 'ping' | 'privatePing', version: string | null) {
    const response = await fetchRequestHandler({
      endpoint: '/trpc',
      req: new Request(`http://localhost/trpc/${path}`),
      router,
      createContext: () =>
        ({
          mobileApp: version && { platform: 'ios', version },
          user: null,
          session: null,
        }) as never,
    });
    const body = (await response.json()) as { error?: { data: { upgradeRequired: boolean } } };
    return { status: response.status, upgradeRequired: body.error?.data.upgradeRequired };
  }

  it('is refused with a flag, signed in or not', async () => {
    expect(await call('ping', '0.9.0')).toEqual({ status: 412, upgradeRequired: true });
    expect(await call('privatePing', '0.9.0')).toEqual({ status: 412, upgradeRequired: true });
  });

  it('does not affect supported versions nor the other clients', async () => {
    expect((await call('ping', '99.0.0')).status).toBe(200);
    expect((await call('ping', null)).status).toBe(200);
  });

  it('does not flag the other errors', async () => {
    expect(await call('privatePing', null)).toEqual({ status: 401, upgradeRequired: false });
  });
});
