import { env } from '@/config/env';
import { type FirstTouch, firstTouch, firstTouchKeys } from '@/lib/attribution';
import { withoutResetToken } from '@/lib/reset-token';
import posthog from 'posthog-js';
import { useSyncExternalStore } from 'react';

export type ConsentStatus = 'pending' | 'granted' | 'denied';

/** Where a booking link was clicked. */
export type BookingLinkSource = 'place_sheet' | 'discovery_result' | 'activity_row' | 'trip_map';

/** Tracking only exists in production builds that were given a PostHog key. */
export const analyticsEnabled = import.meta.env.PROD && !!env.VITE_POSTHOG_KEY;

/**
 * Every custom event the web app sends, with its properties. Event names are the contract
 * with the PostHog funnels and dashboards ("Seego Web — …"): rename one here and there.
 * Never put e-mail addresses or other personal data in these properties.
 */
export interface AnalyticsEvents {
  // Start of the journey (home page)
  trip_start_clicked: { mode: 'guided'; source: 'hero' | 'sample_itinerary' };
  // "Créer mon voyage" quiz
  onboarding_step_completed: { step: number; total_steps: number; question: string };
  onboarding_completed: Record<string, never>;
  onboarding_failed: { message: string };
  // Swipe deck
  discovery_session_started: {
    has_month: boolean;
    has_duration: boolean;
    has_budget: boolean;
  };
  discovery_card_swiped: {
    liked: boolean;
    super_liked: boolean;
    position: number;
    likes: number;
    place_id: string;
    city: string | null;
    reason: 'best' | 'rival' | 'explore';
  };
  discovery_card_detail_opened: { position: number };
  discovery_city_vetoed: { city: string | null; position: number };
  /** "Pas cette ville" on the result; `back_to_swipe`: no other city reached the threshold. */
  discovery_destination_rejected: { city: string; rank: number; back_to_swipe: boolean };
  /** `goal`: opened by itself once the model is sure of the destination. */
  discovery_result_viewed: {
    likes: number;
    skips: number;
    trigger: 'goal' | 'manual';
    confidence: number;
  };
  discovery_restarted: { swipes: number; edit_criteria?: boolean };
  /** `rank`: 1 when the user kept the first city proposed, 2 or 3 for an alternative. */
  discovery_trip_saved: { likes: number; skips: number; rank: number };
  // Trip configuration form and itinerary
  trip_configured: { duration_days: number; travelers: number; is_new_trip: boolean };
  trip_configuration_failed: { message: string };
  itinerary_generated: { source: 'trip_page' };
  itinerary_edited: Record<string, never>;
  activity_replaced: Record<string, never>;
  activity_added: Record<string, never>;
  activity_moved: Record<string, never>;
  /** "Voir l'offre": `partner` when the link is a paid (affiliate) one, `host` the place's site. */
  booking_link_clicked: { source: BookingLinkSource; partner: boolean; host: string | null };
  trip_pdf_downloaded: Record<string, never>;
  trip_save_clicked: { is_logged_in: boolean };
  trip_saved_to_account: Record<string, never>;
  trip_renamed: Record<string, never>;
  // Account
  signup_completed: { method: 'email' };
  email_verified: Record<string, never>;
  login_completed: { method: 'email' };
  /** The provider then takes over the page: the sign-in itself shows up as `$identify`. */
  social_login_clicked: { method: 'apple' | 'google' };
  logout: Record<string, never>;
  password_reset_requested: Record<string, never>;
  password_reset_completed: Record<string, never>;
  guest_trips_claimed: { count: number };
  referral_claimed: Record<string, never>;
  profile_updated: Record<string, never>;
  account_deleted: Record<string, never>;
  // Group trips
  group_trip_created: Record<string, never>;
  group_invite_copied: { source: 'create_button' | 'invite_card' | 'popover' };
  group_trip_joined: { method: 'link' | 'code' };
  group_trip_join_failed: { method: 'link' | 'code'; message: string };
  group_member_removed: Record<string, never>;
  group_trip_deleted: Record<string, never>;
  // Social inspiration import
  inspiration_import_submitted: { platform: string };
  inspiration_imported: { platform: string };
  inspiration_import_failed: { platform: string; message: string };
  inspiration_added_to_trip: { count: number };
  inspiration_deleted: Record<string, never>;
}

export type AnalyticsEventName = keyof AnalyticsEvents;

/**
 * Starts PostHog without cookie or localStorage entry until the visitor accepts the consent
 * banner (GDPR / ePrivacy): until they answer, only page views are counted, anonymously
 * (cookieless mode). After a refusal nothing is sent at all.
 * A no-op in dev or when no key is configured.
 */
export function initAnalytics(): void {
  if (!analyticsEnabled || !env.VITE_POSTHOG_KEY) return;

  posthog.init(env.VITE_POSTHOG_KEY, {
    api_host: env.VITE_POSTHOG_HOST,
    // With a proxied api_host, links to the PostHog UI (toolbar) must still target the EU cloud.
    ui_host: 'https://eu.posthog.com',
    defaults: '2026-01-30',
    opt_out_capturing_by_default: true,
    // Without consent, no cookie or local storage: PostHog hashes the visitor server-side, with a
    // salt rotated daily. `before_send` below then keeps page views only, and nothing after a
    // refusal. Requires cookieless mode to be enabled in the PostHog project settings.
    cookieless_mode: 'on_reject',
    // Anonymous visitors (guests) only get a person profile once they sign in.
    person_profiles: 'identified_only',
    // Session replay (turned on in the PostHog project) only runs after consent. Whatever is
    // typed in a field is masked before it leaves the browser, as the privacy policy says.
    session_recording: {
      maskAllInputs: true,
      // Network timings also hold the page URL, which `mask_personal_data_properties` may miss.
      maskCapturedNetworkRequestFn: (request) => ({
        ...request,
        name: request.name && withoutResetToken(request.name),
      }),
    },
    // The password reset link carries a secret (`/reset-password?token=…`): its value is masked in
    // every URL sent, replays included. Also masks PostHog's own list of ad click ids (gclid…).
    mask_personal_data_properties: true,
    custom_personal_data_properties: ['token'],
    // Tags every event, to tell the web app from the landing page and the mobile app in the
    // shared PostHog project. Not `register`: super properties are lost when the visitor accepts
    // the banner (the cookieless store is swapped for the real one) and on `reset()`.
    before_send: (event) => {
      const consent = posthog.get_explicit_consent_status();
      if (consent === 'denied') return null;
      if (consent === 'pending' && event?.event !== '$pageview') return null;
      if (event) event.properties = { ...event.properties, app: 'web' };
      return event;
    },
  });
}

/** Records a custom event. A no-op when tracking is off or the visitor has not consented. */
export function track<E extends AnalyticsEventName>(
  event: E,
  ...[properties]: AnalyticsEvents[E] extends Record<string, never> ? [] : [AnalyticsEvents[E]]
): void {
  if (!analyticsEnabled) return;
  posthog.capture(event, properties);
}

/**
 * Links the current (possibly guest) browser to the signed-in account, so the funnels follow
 * one person from their first anonymous visit to their account. Only the user id is sent.
 */
export function identifyUser(userId: string, properties: { created_at?: string } = {}): void {
  if (!analyticsEnabled) return;
  if (posthog.get_distinct_id() === userId) return;
  posthog.identify(userId, { is_registered: true }, { ...storedFirstTouch(), ...properties });
}

/** The `first_*` super properties saved at consent time (survives reloads). */
function storedFirstTouch(): Partial<FirstTouch> {
  const stored: Partial<Record<keyof FirstTouch, string>> = {};
  for (const key of firstTouchKeys) {
    const value: unknown = posthog.get_property(key);
    if (typeof value === 'string') stored[key] = value;
  }
  return stored;
}

/**
 * Forgets the identity on logout, so the next person on this device starts anonymous. Without
 * consent there is no identity, and `reset()` would also erase a refusal: page views would be
 * counted again.
 */
export function resetAnalytics(): void {
  if (getConsent() !== 'granted') return;
  posthog.reset();
}

/** Short platform label from a social URL, never the URL itself. */
export function socialPlatform(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    if (host.includes('instagram')) return 'instagram';
    if (host.includes('tiktok')) return 'tiktok';
    return 'other';
  } catch {
    return 'invalid';
  }
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function acceptAnalytics(): void {
  posthog.opt_in_capturing({ captureProperties: firstTouch });
  // Attached to every later event (signup, trip…), so funnels can be split by source.
  posthog.register_once(firstTouch);
  notify();
}

export function refuseAnalytics(): void {
  posthog.opt_out_capturing();
  notify();
}

/** Forgets the stored choice so the banner asks again ("Gérer mes cookies"). */
export function resetConsent(): void {
  posthog.clear_opt_in_out_capturing();
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getConsent(): ConsentStatus {
  return analyticsEnabled ? posthog.get_explicit_consent_status() : 'denied';
}

/** The visitor's current consent choice, kept in sync with PostHog. */
export function useConsent(): ConsentStatus {
  return useSyncExternalStore(subscribe, getConsent, getConsent);
}
