import type { CreateFastifyContextOptions } from '@trpc/server/adapters/fastify';
import { fromNodeHeaders } from 'better-auth/node';
import { env } from '../env.js';
import { auth } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { resolveClientIp } from '../lib/rateLimit.js';

export async function createContext({ req, res }: CreateFastifyContextOptions) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  return {
    req,
    res,
    db,
    /** Real client IP (rate limiting). Absent in server-side callers and tests. */
    clientIp: resolveClientIp(req, env.API_PROXY_SECRET) as string | undefined,
    user: session?.user || null,
    session: session || null,
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
