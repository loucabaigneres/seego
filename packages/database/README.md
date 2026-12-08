# Seego - Database

Drizzle ORM schema, database client, migrations and seeds for PostgreSQL 17 + PostGIS.

Consumed **from `dist/`** (`main: ./dist/index.js`): it must be built before the API can use it. `turbo` does it automatically (`^build` before `dev` / `typecheck`). After editing the schema outside turbo, run:

```bash
pnpm --filter "@seego/database" build
```

## Environment

Its own `.env`, used from your machine, so the host is `localhost` (not `db` as inside Docker):

```env
DATABASE_URL=postgres://admin:password@localhost:5432/seego
```

Against staging or production, pass the URL inline: `DATABASE_URL=<url> pnpm --filter "@seego/database" db:migrate`.

## Scripts

| Script                                    | What it does                                                            |
| ----------------------------------------- | ----------------------------------------------------------------------- |
| `db:generate`                             | `drizzle-kit generate`: SQL migration from schema changes to `drizzle/` |
| `db:migrate`                              | Applies the migrations (`src/migrate.ts`), also run by the CD           |
| `db:seed`                                 | Seeds the database (`src/seeds/index.ts`)                               |
| `db:studio`                               | Drizzle Studio                                                          |
| `db:push`                                 | `drizzle-kit push` (prototyping only, prefer migrations)                |
| `db:promote-admin <email> [--revoke]`     | Grants / revokes the `admin` role (fallback, see below)                 |
| `build` / `typecheck` / `lint` / `format` | `tsc` to `dist/`, `tsc --noEmit`, ESLint, Prettier check                |

## Changing the schema

1. Edit `src/schemas/*.ts` (or `src/enums.ts`) and export new tables from `src/index.ts`.
2. `pnpm --filter "@seego/database" db:generate`, then review the SQL in `drizzle/`.
3. `pnpm --filter "@seego/database" db:migrate`.
4. Commit the schema change **and** the generated migration (`drizzle/*.sql` + `drizzle/meta`).

`drizzle.config.ts` filters the `postgis` extension, which is created by `Dockerfile.db` locally.

## Backups and restore

Drizzle cannot undo a migration: if one destroys data (`DROP TABLE`, `DROP COLUMN`, a badly filtered `UPDATE`...), the only way back is a backup. `.github/workflows/db-backup.yml` backs up the **production** database (staging is never backed up) into a private bucket of the production Supabase project's Storage (S3 API):

| When                                                              | Folder in the bucket        |
| ----------------------------------------------------------------- | --------------------------- |
| Every day at 03:00 UTC (cron)                                     | `production/daily/`         |
| Every production deploy (push on `main`), **before** `db:migrate` | `production/pre-migration/` |
| By hand: **Actions > Database backup > Run workflow**             | `production/manual/`        |

GitHub only runs crons from the default branch (`develop`): the cron uses the workflow as it is on `develop`, but always backs up production. Deploys on `develop` (staging) skip the backup and migrate directly.

Files are named `seego-production-<UTC date>-<kind>[-<short sha>].dump.gpg` and deleted after **30 days** (`BACKUP_RETENTION_DAYS`) by the workflow itself, since Supabase Storage has no lifecycle rules.

### What a backup does

1. `pg_dump --format=custom` of the `public` (every app table, Better Auth included) and `drizzle` (migrations journal) schemas, with a `pg_dump` matching the server's major version. The schemas managed by Supabase (`auth`, `storage`...), the erasure journal (`privacy`) and the rows of PostGIS's `spatial_ref_sys` (recreated by the extension) are not dumped.
2. `pg_restore --list` on the file, to make sure it can be read.
3. Encryption with GPG (AES-256) using `DB_BACKUP_PASSPHRASE`: the bucket is private, but the file holds every user's personal data.
4. Upload to the bucket, then a read-back of its size: the job fails unless the whole file is there.
5. Deletion of the backups older than 30 days (a failure here only warns).
6. Purge of the erasure journal entries older than 37 days (retention + `ERASURE_JOURNAL_MARGIN_DAYS`), only if step 5 succeeded (see "Deleted accounts and backups").

In the production CD, if steps 1 to 4 fail, the migrations are not applied, Render is not triggered and web/admin are not deployed. A failed cron run sends the usual GitHub Actions failure e-mail to whoever last edited the cron line.

### Bucket access

The `backups` bucket is private and its rules are in `supabase/backups-bucket.sql` (applied by hand in the SQL editor of the production project, safe to run again): GPG files only, 50 MB at most, and a **restrictive** RLS policy that refuses the bucket to `anon` and `authenticated` (publishable key, app users) even if a broader policy is added on `storage.objects` later.

RLS does not apply to the **S3 access keys** (Storage > S3 > Access keys), the dashboard or the `postgres` / `service_role` roles: an S3 key reads and deletes every bucket of the project and cannot be scoped. So the keys live only in the `production` GitHub environment and on the machine of whoever restores, are revoked and recreated when someone leaves the team (and from time to time), and only the organisation's admins have access to the Supabase project.

### Deleted accounts and backups

A backup taken before an account deletion still holds the account, for up to 30 days. Backups are never rewritten; instead:

- `deleteAccount` (`apps/api/src/lib/account/deleteAccount.ts`) records the user ID in `privacy.account_erasure`, in the same transaction as the erasure;
- the `privacy` schema is not dumped, so a restore (`pg_restore --clean`) neither drops nor rewinds the journal;
- after any restore, `pnpm --filter @seego/api apply-erasures` erases again, with the same `deleteAccount`, every journaled account the backup brought back. **The API must not go back online before.**
- the backup workflow purges the entries older than the retention plus 7 days: no backup can hold those accounts anymore.

### Restoring after a bad migration

Whoever merged the migration leads, with a second person checking each command against the right database.

1. **Stop the damage.** Roll Render back to the previous deploy (Render dashboard, API service, **Events**, then **Rollback** on the previous deploy) so that the API stops writing with the new schema.
2. **Revert the migration in git** (remove the `drizzle/*.sql` file, its snapshot and its entry in `drizzle/meta/_journal.json`), on a branch that is not merged yet. Restoring brings `drizzle.__drizzle_migrations` back to its previous state, so the next deploy would apply the same migration again.
3. **Get the backup**: the `pre-migration` one of the failed deploy (its name ends with the deployed commit), or the latest `daily` one. Download it from the Supabase dashboard (**Storage > backups**), or with the S3 keys:

   ```bash
   aws s3 cp s3://backups/production/pre-migration/<file>.dump.gpg . \
     --endpoint-url https://<project-ref>.storage.supabase.co/storage/v1/s3 --region <region>
   gpg --decrypt --output backup.dump <file>.dump.gpg   # asks for DB_BACKUP_PASSPHRASE
   # Every entry except the `public` schema itself, which already exists (PostGIS lives in it):
   # with --clean, pg_restore would try to drop it and the whole restore would fail.
   pg_restore --list backup.dump | grep -v -E ' SCHEMA - public | COMMENT - SCHEMA public ' > restore.list
   ```

   `pg_dump` / `pg_restore` must be at least the server's version (17): `brew install postgresql@17`, or run them from the `postgres:17` Docker image.

4. **Try the restore locally first** (see below) and check the data that was lost is in it.
5. **Restore** on the database (Session pooler URL, without `uselibpqcompat`):

   ```bash
   pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction \
     --use-list restore.list --dbname "<SUPABASE_DATABASE_URL>" backup.dump
   ```

   `--clean --if-exists` drops then recreates every object of the dump; `--single-transaction` leaves the database untouched if anything fails. Objects **created** by the bad migration are not in the dump, so they stay: drop them by hand afterwards.

6. **Erase again the accounts deleted since the backup**, before the API serves anyone (same URL; `--dry-run` first to see the list):

   ```bash
   DATABASE_URL="<SUPABASE_DATABASE_URL>" pnpm --filter @seego/api apply-erasures --dry-run
   DATABASE_URL="<SUPABASE_DATABASE_URL>" pnpm --filter @seego/api apply-erasures
   ```

7. Check the API (`/health`, sign-in, a trip), then deploy the reverted branch.

### Testing a restore locally

Do it from time to time: a backup that was never restored is not a backup. With the Docker database running (`docker-compose up -d db`):

```bash
docker cp backup.dump seego_db:/tmp/backup.dump
docker cp restore.list seego_db:/tmp/restore.list
docker exec seego_db createdb -U admin seego_restore
docker exec seego_db pg_restore -U admin --no-owner --no-privileges --single-transaction \
  --use-list /tmp/restore.list --dbname seego_restore /tmp/backup.dump
```

Then start the API on it (`DATABASE_URL=postgres://admin:password@localhost:5432/seego_restore PORT=3001 pnpm --filter @seego/api exec tsx src/index.ts`) and check `/health`, sign-in and trips. Remove it with `docker exec seego_db dropdb -U admin seego_restore`.

## Layout

```
src/
  index.ts          createClient(url) + re-exports every schema and enum
  enums.ts          Postgres enums
  schemas/          auth (Better Auth tables), admin, catalogue, document, inspiration,
                    onboarding, payment, trip, waitlist
  catalogue/        Helpers to write catalogue content
  seeds/            One file per domain; index.ts picks which ones run
  migrate.ts        Migration runner
  promote-admin.ts  Admin role script
drizzle/            Generated SQL migrations (never edit by hand)
```

## Seeds

`db:seed` currently runs only the discovery content seed (`discovery.seed.ts`). The other seeds (admin, inspirations, trips, payments, documents) are commented out in `src/seeds/index.ts`: uncomment them locally if you need that data.

The discovery seed also imports the places of `data.json` when the file is present. It is gitignored (large scraped dataset): without it, that step is skipped.

## Admin role script

Normally, admins are promoted from the back-office (**Administrateurs** page, see `apps/admin/README.md`). The script is the fallback when no admin can sign in anymore:

```bash
pnpm --filter "@seego/database" db:promote-admin prenom@seego.fr
pnpm --filter "@seego/database" db:promote-admin prenom@seego.fr --revoke   # back to 'traveler'
```

It writes to `admin_role_events` (without an author) but sends no email.
