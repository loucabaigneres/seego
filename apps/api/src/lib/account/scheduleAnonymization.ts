import * as Sentry from '@sentry/node';
import type { db as appDb } from '../db.js';
import { anonymizeExpiredTrips } from './anonymizeTrips.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Runs the anonymisation of expired trips shortly after start-up, then once a day. A failure is
 * reported and retried the next day; it never stops the API. Returns the function that stops it.
 */
export function scheduleTripAnonymization(db: typeof appDb) {
  const run = async () => {
    try {
      const count = await anonymizeExpiredTrips(db);
      if (count > 0) console.warn(`[anonymizeTrips] ${count} deleted trip(s) anonymised`);
    } catch (error) {
      Sentry.captureException(error);
      console.error('[anonymizeTrips] failed:', error);
    }
  };
  const first = setTimeout(run, 60_000);
  const daily = setInterval(run, DAY_MS);
  first.unref();
  daily.unref();
  return () => {
    clearTimeout(first);
    clearInterval(daily);
  };
}
