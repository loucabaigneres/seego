/**
 * Waitlist referral link (`app.seego.fr/?ref=<code>`): the code is read when the app loads and
 * kept on this device until the visitor creates an account, which then counts for the waitlist
 * member who shared the link (see `useClaimReferral`). A functional value, not a tracker: it is
 * only sent to our API, once, after sign-up.
 */

const REFERRAL_KEY = 'seego_referral';
/** A link followed more than this long before the sign-up no longer counts. */
const MAX_AGE_MS = 30 * 24 * 3600 * 1000;
const CODE = /^[a-z0-9]{4,16}$/;

type StoredReferral = { code: string; at: number };

function captureFromUrl() {
  if (typeof window === 'undefined') return;
  const code = new URLSearchParams(window.location.search).get('ref')?.trim().toLowerCase();
  if (!code || !CODE.test(code)) return;
  try {
    localStorage.setItem(REFERRAL_KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    // Storage unavailable (private mode): the referral is simply not counted.
  }
}

captureFromUrl();

/** The referral code waiting to be claimed on this device, if any. */
export function pendingReferralCode(): string | null {
  try {
    const raw = localStorage.getItem(REFERRAL_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Partial<StoredReferral>;
    if (typeof stored.code !== 'string' || typeof stored.at !== 'number') return null;
    if (Date.now() - stored.at > MAX_AGE_MS) {
      localStorage.removeItem(REFERRAL_KEY);
      return null;
    }
    return stored.code;
  } catch {
    return null;
  }
}

export function clearReferralCode() {
  try {
    localStorage.removeItem(REFERRAL_KEY);
  } catch {
    // Nothing to clear.
  }
}
