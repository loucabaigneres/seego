import { schema } from '@seego/database';
import { and, eq } from 'drizzle-orm';
import type { db as appDb } from '../db.js';

const { account } = schema;

/**
 * The user's Apple account, if any: its Apple ID (`sub`, to check whose authorization a code
 * is) and the refresh token Better Auth stored when they signed in through the redirect flow
 * (web). The token is stored as is: `account.encryptOAuthTokens` is not enabled in auth.ts (if it
 * ever is, decrypt it here); native iOS sign-ins keep none.
 */
export async function findAppleAccount(
  db: typeof appDb,
  userId: string,
): Promise<{ subject: string; refreshToken: string | null } | null> {
  const [row] = await db
    .select({ subject: account.accountId, refreshToken: account.refreshToken })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'apple')))
    .limit(1);
  return row ?? null;
}
