import { schema } from '@seego/database';
import { and, eq } from 'drizzle-orm';
import type { db as appDb } from '../db.js';

const { account } = schema;

/**
 * Refresh token Better Auth stored for this user's Apple account, when they signed in through the
 * redirect flow (web), used to revoke their Apple authorization on deletion. Stored as is:
 * `account.encryptOAuthTokens` is not enabled in auth.ts (if it ever is, decrypt it here).
 * `null` for native iOS sign-ins, which keep no Apple token.
 */
export async function findAppleRefreshToken(
  db: typeof appDb,
  userId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ refreshToken: account.refreshToken })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'apple')))
    .limit(1);
  return row?.refreshToken ?? null;
}
