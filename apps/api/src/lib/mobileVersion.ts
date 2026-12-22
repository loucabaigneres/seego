/** Header sent by the mobile app with every tRPC call: `<platform>/<version>`, e.g. `ios/1.2.0`. */
export const MOBILE_APP_HEADER = 'x-seego-mobile-app';

/**
 * Oldest mobile version the API still accepts, per platform (the stores do not publish at the same
 * time). Older apps only show their "update required" screen.
 * Raise it for a breaking change, a security flaw or a blocking bug, and only once the new version is
 * available to 100 % of users on the store: otherwise some are locked out with nothing to update to.
 */
export const MIN_MOBILE_VERSION: Record<MobilePlatform, string> = {
  ios: '1.1.0',
  android: '1.1.0',
};

/**
 * Version older apps are invited to install, with a banner they can close (shown once per version).
 * Raise it after a release worth telling users about, under the same 100 % condition.
 */
export const RECOMMENDED_MOBILE_VERSION: Record<MobilePlatform, string> = {
  ios: '1.1.0',
  android: '1.1.0',
};

export type MobilePlatform = 'ios' | 'android';
export type MobileApp = { platform: MobilePlatform; version: string };

/** Cause of the error sent to an outdated app: the error formatter turns it into a flag. */
export class UpgradeRequiredError extends Error {}

/** The mobile app behind a request, or null for any other client (web, admin, app up to 1.1.0). */
export function parseMobileApp(value: unknown): MobileApp | null {
  const match = typeof value === 'string' ? /^(ios|android)\/(\d+\.\d+\.\d+)$/.exec(value) : null;
  return match ? { platform: match[1] as MobilePlatform, version: match[2]! } : null;
}

/** Negative when `a` is older than `b`. Compares numbers, so that 1.10.0 is newer than 1.9.0. */
export function compareVersions(a: string, b: string): number {
  const [left, right] = [a.split('.').map(Number), b.split('.').map(Number)];
  for (let i = 0; i < 3; i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

export function isOutdated(app: MobileApp, minimum = MIN_MOBILE_VERSION): boolean {
  return compareVersions(app.version, minimum[app.platform]) < 0;
}

/** The version to suggest to this app, or null when it is recent enough. */
export function recommendedUpdate(
  app: MobileApp | null,
  recommended = RECOMMENDED_MOBILE_VERSION,
): string | null {
  return app && isOutdated(app, recommended) ? recommended[app.platform] : null;
}
