export const GUEST_ID_KEY = 'seego_guest_id';

/** Header the API reads to know which guest trips this browser owns (see `apps/api/src/lib/tripAccess.ts`). */
export const GUEST_ID_HEADER = 'x-seego-guest-id';

/** This browser's anonymous identity, created on first use. Empty outside a browser. */
export function getOrCreateGuestId(): string {
  if (typeof window === 'undefined') return '';

  let storedId = localStorage.getItem(GUEST_ID_KEY);
  if (!storedId) {
    storedId = `guest_${crypto.randomUUID()}`;
    localStorage.setItem(GUEST_ID_KEY, storedId);
  }
  return storedId;
}
