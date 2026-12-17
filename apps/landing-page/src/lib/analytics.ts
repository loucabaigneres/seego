import type { PostHog } from 'posthog-js';
import { useSyncExternalStore } from 'react';
import { env } from '../env';

export type ConsentStatus = 'pending' | 'granted' | 'denied';

const posthogKey = env.VITE_POSTHOG_KEY;

/**
 * Every custom event the landing page sends. Event names are the contract with the PostHog
 * funnels and dashboards ("Seego Landing — …"). Never put the e-mail address in them.
 */
export interface AnalyticsEvents {
  section_viewed: { section: string; index: number };
  hero_cta_clicked: Record<string, never>;
  header_cta_clicked: Record<string, never>;
  webapp_cta_clicked: Record<string, never>;
  waitlist_form_started: { position: string };
  waitlist_submit_failed: { position: string; reason: 'invalid_email' | 'server_error' };
  waitlist_joined: { position: string };
  contact_form_started: Record<string, never>;
  contact_submit_failed: { reason: 'invalid_input' | 'server_error' };
  contact_sent: Record<string, never>;
  survey_clicked: Record<string, never>;
  faq_opened: { question: string; index: number };
  language_changed: { locale: string };
}

/** Tracking only exists in production builds that were given a PostHog key. */
export const analyticsEnabled = import.meta.env.PROD && !!posthogKey;

let posthogReady: Promise<PostHog> | null = null;
let posthogInstance: PostHog | null = null;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/**
 * Starts PostHog without cookie or localStorage entry until the visitor accepts the consent
 * banner (GDPR / ePrivacy): until they answer, only page views are counted, anonymously
 * (cookieless mode). After a refusal nothing is sent at all.
 */
export function initAnalytics(): void {
  if (!analyticsEnabled || !posthogKey) return;

  // posthog-js is ~375 kB: its own chunk, fetched once the page has settled (events sent before
  // that wait for it, in order).
  const key = posthogKey;
  posthogReady = new Promise((resolve) => {
    const load = () =>
      void import('posthog-js').then(({ default: posthog }) => {
        initPostHog(posthog, key);
        resolve(posthog);
      });
    if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 3000 });
    else setTimeout(load, 1500);
  });
}

function initPostHog(posthog: PostHog, key: string): void {
  posthog.init(key, {
    api_host: env.VITE_POSTHOG_HOST,
    defaults: '2026-01-30', // pageviews, autocapture and anonymous-profile defaults
    opt_out_capturing_by_default: true,
    // Without consent, no cookie or local storage: PostHog hashes the visitor server-side, with a
    // salt rotated daily. `before_send` below then keeps page views only, and nothing after a
    // refusal. Requires cookieless mode to be enabled in the PostHog project settings.
    cookieless_mode: 'on_reject',
    // Session replay is on in the shared PostHog project for the web app only: the landing
    // page's privacy policy does not cover it.
    disable_session_recording: true,
    // Tags every event (pageviews and autocapture included) so the web app and the landing
    // page can share one PostHog project and still be told apart reliably, with the language
    // the page was shown in (<html lang>, kept in sync by the I18nProvider).
    before_send: (event) => {
      const consent = posthog.get_explicit_consent_status();
      if (consent === 'denied') return null;
      if (consent === 'pending' && event?.event !== '$pageview') return null;
      if (event) {
        event.properties = {
          ...event.properties,
          app: 'landing',
          lang: document.documentElement.lang,
        };
      }
      return event;
    },
  });
  posthogInstance = posthog;
  notify(); // the consent choice is known now: the banner can show or stay away
}

/** Records a custom event. A no-op when tracking is off or the visitor has not consented. */
export function track<E extends keyof AnalyticsEvents>(
  name: E,
  ...[properties]: AnalyticsEvents[E] extends Record<string, never> ? [] : [AnalyticsEvents[E]]
): void {
  void posthogReady?.then((posthog) => posthog.capture(name, properties));
}

export function acceptAnalytics(): void {
  posthogInstance?.opt_in_capturing();
  notify();
}

export function refuseAnalytics(): void {
  posthogInstance?.opt_out_capturing();
  notify();
}

/** Forgets the stored choice so the banner asks again ("Gérer mes cookies"). */
export function resetConsent(): void {
  posthogInstance?.clear_opt_in_out_capturing();
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getConsent(): ConsentStatus {
  // Nothing to ask (and no banner) until PostHog has loaded and can tell what was chosen.
  return posthogInstance?.get_explicit_consent_status() ?? 'denied';
}

/** The visitor's current consent choice, kept in sync with PostHog. */
export function useConsent(): ConsentStatus {
  return useSyncExternalStore(subscribe, getConsent, getConsent);
}
