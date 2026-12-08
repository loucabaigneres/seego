import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createTRPCRouter, publicProcedure } from './init.js';

const router = createTRPCRouter({
  echo: publicProcedure
    .input(
      z.object({ title: z.string().min(1, 'Le titre ne peut pas être vide.'), count: z.number() }),
    )
    .mutation(({ input }) => input),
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
