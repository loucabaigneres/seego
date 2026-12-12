import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../env.js';

/**
 * Newsletter unsubscribe links.
 *
 * The token is `<base64url(email)>.<hmac>`: stateless, no expiry (an
 * unsubscribe link must keep working in old e-mails) and impossible to forge
 * for someone else's address without BETTER_AUTH_SECRET.
 */

/**
 * What a token is good for: a vote token cannot unsubscribe anyone, and the other way round.
 * The same scheme signs the newsletter vote links (`contact.vote_token`).
 */
type TokenPurpose = 'unsubscribe' | 'vote';

function sign(purpose: TokenPurpose, payload: string) {
  return createHmac('sha256', env.BETTER_AUTH_SECRET)
    .update(`${purpose}:${payload}`)
    .digest('base64url');
}

function createEmailToken(purpose: TokenPurpose, email: string) {
  const payload = Buffer.from(email.trim().toLowerCase()).toString('base64url');
  return `${payload}.${sign(purpose, payload)}`;
}

function verifyEmailToken(purpose: TokenPurpose, token: string): string | null {
  const [payload, signature, ...rest] = token.split('.');
  if (!payload || !signature || rest.length > 0) return null;

  const expected = Buffer.from(sign(purpose, payload));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  return Buffer.from(payload, 'base64url').toString();
}

export const createUnsubscribeToken = (email: string) => createEmailToken('unsubscribe', email);

/** Returns the e-mail encoded in a valid token, or null if the token is invalid. */
export const verifyUnsubscribeToken = (token: string) => verifyEmailToken('unsubscribe', token);

/** Token identifying a subscriber in the vote links of a newsletter. */
export const createVoteToken = (email: string) => createEmailToken('vote', email);

export const verifyVoteToken = (token: string) => verifyEmailToken('vote', token);

/** Public URL to put in newsletter e-mails (and the List-Unsubscribe header). */
export function buildUnsubscribeUrl(email: string) {
  const base = env.BETTER_AUTH_URL.replace(/\/$/, '');
  return `${base}/unsubscribe?token=${createUnsubscribeToken(email)}`;
}
