/* eslint-disable no-console */
/**
 * After restoring a backup, erases again every account deleted since (GDPR right to erasure).
 * Run it on the restored database BEFORE the API goes back online:
 *
 *   DATABASE_URL=postgres://... pnpm --filter @seego/api apply-erasures [--dry-run]
 *
 * The journal `privacy.account_erasure` is filled by `deleteAccount` and is not part of the
 * backups, so the restore left it as it was. Each listed account the backup brought back (present
 * and not anonymised) is deleted again with the same `deleteAccount` as the app (account
 * anonymised, trips soft-deleted or handed over, imported places detached...), one transaction per
 * account. Safe to run several times.
 *
 * `--dry-run` only lists the accounts that would be erased.
 */
import { createClient, schema } from '@seego/database';
import { and, asc, inArray, isNull, ne, or } from 'drizzle-orm';
import { ACCOUNT_DELETED_REASON } from '../lib/account/anonymize.js';
import { deleteAccount } from '../lib/account/deleteAccount.js';

const dryRun = process.argv.includes('--dry-run');
const { DATABASE_URL } = process.env;

if (!DATABASE_URL) {
  console.error('Usage: DATABASE_URL=... tsx src/scripts/apply-erasures.ts [--dry-run]');
  process.exit(1);
}

const { accountErasure, user } = schema;
const db = createClient(DATABASE_URL);

const journal = await db
  .select({ userId: accountErasure.userId, erasedAt: accountErasure.erasedAt })
  .from(accountErasure)
  .orderBy(asc(accountErasure.erasedAt));
const present =
  journal.length === 0
    ? new Set<string>()
    : new Set(
        (
          await db
            .select({ id: user.id })
            .from(user)
            .where(
              and(
                inArray(
                  user.id,
                  journal.map((entry) => entry.userId),
                ),
                // Already anonymised: nothing to do again.
                or(isNull(user.banReason), ne(user.banReason, ACCOUNT_DELETED_REASON)),
              ),
            )
        ).map((row) => row.id),
      );
const toErase = journal.filter((entry) => present.has(entry.userId));

console.log(
  `${dryRun ? '[dry-run] ' : ''}${journal.length} erasures in the journal, ${toErase.length} accounts back in ${new URL(DATABASE_URL).host}`,
);

for (const { userId, erasedAt } of toErase) {
  if (dryRun) {
    console.log(`  would erase ${userId} (erased ${erasedAt.toISOString()})`);
    continue;
  }
  const result = await deleteAccount(db, userId);
  console.log(
    `  erased ${userId} (erased ${erasedAt.toISOString()}): ${result.deletedTrips} trips soft-deleted, ${result.transferredTrips} handed over`,
  );
}

console.log(
  dryRun ? '[dry-run] nothing written' : `Done: ${toErase.length} accounts erased again.`,
);
process.exit(0);
