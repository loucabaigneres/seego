import * as Sentry from '@sentry/react-native';

import { SENTRY_DSN, SENTRY_ENVIRONMENT } from '@/env';

/**
 * Starts Sentry (JavaScript errors and native crashes). A no-op without a DSN.
 * No personal data leaves the phone: no IP, cookies, headers or bodies, and no query strings
 * in breadcrumbs (tRPC GET calls carry their whole input, medical conditions included, in `?input=`).
 */
export function initErrorTracking(): void {
  if (!SENTRY_DSN) return;

  Sentry.init({
    dsn: SENTRY_DSN,
    environment: SENTRY_ENVIRONMENT,
    // No IP, cookies, headers or bodies, here and in the native iOS/Android SDKs. The React Native
    // SDK keeps this option instead of `dataCollection`, which the native SDKs don't understand.
    // The user id is set by useErrorTrackingUser, nothing else.
    sendDefaultPii: false,
    // No console breadcrumbs: console messages can contain anything (API errors with their input…).
    integrations: [Sentry.breadcrumbsIntegration({ console: false })],
    // Breadcrumbs of HTTP calls keep full URLs: drop their query strings.
    beforeBreadcrumb(breadcrumb) {
      const data = breadcrumb.data;
      if (data && typeof data.url === 'string') data.url = data.url.split('?')[0];
      return breadcrumb;
    },
  });
}

/** Ties the next errors to the signed-in account (id only), or to nobody after sign-out. */
export function setErrorTrackingUser(userId: string | undefined): void {
  Sentry.setUser(userId ? { id: userId } : null);
}
