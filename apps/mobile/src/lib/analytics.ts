import PostHog from 'posthog-react-native';
import { useSyncExternalStore } from 'react';

import { POSTHOG_KEY } from '@/env';

import { type ConsentChoice, parseConsent, serializeConsent } from './analytics-rules';
import { STORAGE_KEYS, storage } from './storage';

/** `loading` until the stored answer has been read; `pending` when the user must be asked. */
export type ConsentStatus = 'loading' | 'pending' | ConsentChoice;

type SignInMethod = 'email' | 'google' | 'apple';

/** Where a booking link was clicked. */
export type BookingLinkSource = 'place_sheet' | 'discovery_result' | 'activity_row' | 'trip_map';

/**
 * Every custom event the mobile app sends. Names and properties are the same as the web app's
 * (`apps/web/src/lib/analytics.ts`) for the same action, so funnels can compare both; the
 * PostHog dashboards rely on them. Never put e-mail addresses or other personal data in them.
 */
export interface AnalyticsEvents {
  // Start of the journey (home screen)
  trip_start_clicked: { mode: 'guided'; source: 'hero' };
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
  discovery_restarted: { swipes: number };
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
  trip_pdf_downloaded: { action: 'download' | 'share' };
  trip_save_clicked: { is_logged_in: boolean };
  trip_saved_to_account: Record<string, never>;
  trip_renamed: Record<string, never>;
  trip_deleted: Record<string, never>;
  // Account. Google and Apple create the account on the first sign-in: only `login_completed`.
  signup_completed: { method: 'email' };
  email_verified: Record<string, never>;
  login_completed: { method: SignInMethod };
  logout: Record<string, never>;
  password_reset_requested: Record<string, never>;
  guest_trips_claimed: { count: number };
  profile_updated: Record<string, never>;
  account_deleted: Record<string, never>;
  // Group trips
  group_trip_created: Record<string, never>;
  group_invite_copied: { source: 'participants' };
  group_invite_shared: Record<string, never>;
  group_trip_joined: { method: 'invitation' };
  group_trip_join_failed: { method: 'invitation'; message: string };
  group_member_removed: Record<string, never>;
  group_trip_left: Record<string, never>;
  group_trip_deleted: Record<string, never>;
  // Social inspiration import
  inspiration_import_submitted: { platform: string };
  inspiration_imported: { platform: string };
  inspiration_import_failed: { platform: string; message: string };
  inspiration_added_to_trip: { count: number };
  inspiration_deleted: Record<string, never>;
}

/** Without a key nothing is measured, and the app never asks. */
export const analyticsEnabled = !!POSTHOG_KEY;

/** Created on consent only: before that, the SDK neither stores nor sends anything. */
let client: PostHog | null = null;
let consent: ConsentStatus = analyticsEnabled ? 'loading' : 'denied';

const listeners = new Set<() => void>();

function setConsent(next: ConsentStatus) {
  consent = next;
  listeners.forEach((listener) => listener());
}

function startClient() {
  if (!POSTHOG_KEY) return;
  client ??= new PostHog(POSTHOG_KEY, {
    host: 'https://eu.i.posthog.com',
    // Application Installed / Updated / Opened / Backgrounded.
    captureAppLifecycleEvents: true,
    // Guests only get a person profile once they sign in, as on the web.
    personProfiles: 'identified_only',
    // Neither feature flags nor surveys are used.
    preloadFeatureFlags: false,
    disableSurveys: true,
    // Runs on every event. Not `register`: super properties are erased by `reset()` on sign-out.
    before_send: (event) => {
      if (!event) return event;
      // `url` is the link that opened the app (Application Opened): it can carry an invite code.
      const properties: typeof event.properties = { ...event.properties, app: 'mobile' };
      delete properties.url;
      return { ...event, properties };
    },
  });
  // PostHog remembers an earlier refusal on its own.
  void client.optIn();
}

/** Reads the stored answer, and starts measuring if it was yes. Call once at startup. */
export async function initAnalytics(): Promise<void> {
  if (!analyticsEnabled) return;
  const raw = await storage.get(STORAGE_KEYS.analyticsConsent).catch(() => null);
  // Answered while the storage was being read.
  if (consent !== 'loading') return;
  const choice = parseConsent(raw, Date.now());
  if (choice === 'granted') startClient();
  setConsent(choice ?? 'pending');
}

/** Records the answer. Refusing after having accepted stops everything and forgets the visitor. */
export function answerConsent(choice: ConsentChoice): void {
  if (!analyticsEnabled) return;
  if (choice === 'granted') {
    startClient();
  } else {
    client?.reset([]);
    void client?.optOut();
  }
  setConsent(choice);
  // If the write fails, the question simply comes back at the next launch.
  storage
    .set(STORAGE_KEYS.analyticsConsent, serializeConsent(choice, Date.now()))
    .catch(() => undefined);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useConsent(): ConsentStatus {
  return useSyncExternalStore(subscribe, () => consent);
}

/** Records a custom event. A no-op without consent. */
export function track<E extends keyof AnalyticsEvents>(
  event: E,
  ...[properties]: AnalyticsEvents[E] extends Record<string, never> ? [] : [AnalyticsEvents[E]]
): void {
  if (consent === 'granted') client?.capture(event, properties);
}

/** Records a screen view (`$screen`), the mobile counterpart of a page view. */
export function trackScreen(name: string): void {
  if (consent === 'granted') void client?.screen(name);
}

/** Links this device to the signed-in account. Only the user id is sent. */
export function identifyUser(userId: string, properties: { created_at?: string } = {}): void {
  if (consent !== 'granted') return;
  client?.identify(userId, { $set: { is_registered: true }, $set_once: properties });
}

/** Forgets the identity on sign-out: the next person on this phone starts anonymous. */
export function resetAnalytics(): void {
  if (consent === 'granted') client?.reset();
}
