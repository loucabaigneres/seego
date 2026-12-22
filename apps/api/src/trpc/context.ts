import type { CreateFastifyContextOptions } from '@trpc/server/adapters/fastify';
import { fromNodeHeaders } from 'better-auth/node';
import { auth } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { MOBILE_APP_HEADER, parseMobileApp } from '../lib/mobileVersion.js';
import { GUEST_ID_HEADER, parseGuestId } from '../lib/tripAccess.js';

export async function createContext({ req, res }: CreateFastifyContextOptions) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  return {
    req,
    res,
    db,
    /** Real client IP (rate limiting), resolved by Fastify's `trustProxy`. Absent in server-side callers and tests. */
    clientIp: req.ip as string | undefined,
    user: session?.user || null,
    session: session || null,
    /** This browser's guest id (`x-seego-guest-id`), used to own trips before signing up. */
    guestId: parseGuestId(req.headers[GUEST_ID_HEADER]),
    /** Platform and version of the mobile app, null for the other clients. */
    mobileApp: parseMobileApp(req.headers[MOBILE_APP_HEADER]),
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
