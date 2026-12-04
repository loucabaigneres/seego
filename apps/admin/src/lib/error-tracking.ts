import { env } from '@/config/env';
import { apiBaseUrl } from '@/lib/api-url';
import * as Sentry from '@sentry/react';
import { isNotFound, isRedirect } from '@tanstack/react-router';
import type { ErrorInfo } from 'react';

/**
 * Starts Sentry. A no-op without a DSN (local dev, previews without secrets).
 * No personal data leaves the browser: no IP, cookies, headers or bodies, and no query strings
 * (tRPC GET calls carry their whole input, medical conditions included, in `?input=`).
 */
export function initErrorTracking(): void {
  if (!env.VITE_SENTRY_DSN) return;

  Sentry.init({
    dsn: env.VITE_SENTRY_DSN,
    environment: env.VITE_SENTRY_ENVIRONMENT,
    // Reports go through our API (POST /sentry-tunnel), not straight to sentry.io: ad blockers
    // drop those requests, and the visitor's IP address never reaches Sentry.
    tunnel: `${apiBaseUrl}/sentry-tunnel`,
    dataCollection: {
      userInfo: false, // the user id is set by useErrorTrackingUser, nothing else
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    // No console breadcrumbs: console messages can contain anything (API errors with their input…).
    integrations: (defaults) => defaults.filter((integration) => integration.name !== 'Console'),
    // Breadcrumbs (fetch calls, navigations) keep full URLs: drop their query strings.
    beforeBreadcrumb(breadcrumb) {
      const data = breadcrumb.data;
      if (data) {
        for (const key of ['url', 'from', 'to']) {
          if (typeof data[key] === 'string') data[key] = data[key].split('?')[0];
        }
      }
      return breadcrumb;
    },
  });
}

/** Ties the next errors to the signed-in account (id only), or to nobody after logout. */
export function setErrorTrackingUser(userId: string | undefined): void {
  Sentry.setUser(userId ? { id: userId } : null);
}

/**
 * React 19 root error hooks. `onCaughtError` also sees what TanStack Router's error boundaries
 * catch (route components and loaders), which never reaches `onUncaughtError`.
 */
export const reactErrorHooks = {
  onUncaughtError: Sentry.reactErrorHandler(),
  onCaughtError(error: unknown, errorInfo: ErrorInfo) {
    // Router control flow, not bugs.
    if (isRedirect(error) || isNotFound(error)) return;
    Sentry.captureReactException(error, errorInfo);
  },
};
