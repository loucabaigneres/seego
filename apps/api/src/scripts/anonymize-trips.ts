/* eslint-disable no-console */
/**
 * Anonymises now every trip deleted for more than 24 months (the API also does it once a day):
 *
 *   DATABASE_URL=postgres://... pnpm --filter @seego/api anonymize-trips [--dry-run]
 *
 * `--dry-run` only counts the trips that would be anonymised.
 */
import { createClient, schema } from '@seego/database';
import { and, count, isNotNull, isNull, lt } from 'drizzle-orm';
import { anonymizeExpiredTrips, retentionCutoff } from '../lib/account/anonymizeTrips.js';

const { DATABASE_URL } = process.env;
if (!DATABASE_URL) {
  console.error('Usage: DATABASE_URL=... tsx src/scripts/anonymize-trips.ts [--dry-run]');
  process.exit(1);
}

const db = createClient(DATABASE_URL);
const { trip } = schema;

if (process.argv.includes('--dry-run')) {
  const [{ due }] = await db
    .select({ due: count() })
    .from(trip)
    .where(
      and(
        isNotNull(trip.deletedAt),
        lt(trip.deletedAt, retentionCutoff()),
        isNull(trip.anonymizedAt),
      ),
    );
  console.log(`${due} trip(s) would be anonymised.`);
} else {
  console.log(`${await anonymizeExpiredTrips(db)} trip(s) anonymised.`);
}
process.exit(0);
