/** Pure rules of the audience measurement, kept apart from the PostHog SDK so they can be tested. */

export type ConsentChoice = 'granted' | 'denied';

/** The answer is asked again after 6 months, as the privacy policy says. */
const CONSENT_LIFETIME_MS = 182 * 24 * 60 * 60 * 1000;

export function serializeConsent(choice: ConsentChoice, now: number): string {
  return JSON.stringify({ choice, at: now });
}

/** The stored answer, or `null` when there is none, it is unreadable or too old. */
export function parseConsent(raw: string | null, now: number): ConsentChoice | null {
  if (!raw) return null;
  try {
    const { choice, at } = JSON.parse(raw) as { choice?: unknown; at?: unknown };
    if (choice !== 'granted' && choice !== 'denied') return null;
    if (typeof at !== 'number' || now - at > CONSENT_LIFETIME_MS) return null;
    return choice;
  } catch {
    return null;
  }
}

/**
 * Screen name from Expo Router's segments: the route pattern (`/trip/[tripId]`), never the real
 * path, which carries trip ids and invite codes. Groups such as `(tabs)` are left out.
 */
export function screenName(segments: readonly string[]): string {
  return `/${segments.filter((segment) => !/^\(.*\)$/.test(segment)).join('/')}`;
}

/** Short platform label from a social URL, never the URL itself (same labels as the web). */
export function socialPlatform(url: string): string {
  const host = /^https?:\/\/([^/?#]+)/i.exec(url)?.[1]?.toLowerCase();
  if (!host) return 'invalid';
  if (host.includes('instagram')) return 'instagram';
  if (host.includes('tiktok')) return 'tiktok';
  return 'other';
}
