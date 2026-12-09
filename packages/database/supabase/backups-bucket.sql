-- Access rules of the `backups` bucket (production Supabase project only; staging has no backup).
-- Not a Drizzle migration: the `storage` schema belongs to Supabase. Apply it by hand in the SQL
-- editor of the production project (Database > SQL editor). Safe to run again.
--
-- Who can reach the bucket afterwards:
--   - the S3 access keys (CI, restore procedure), the dashboard and the `postgres`/`service_role`
--     roles: unchanged, they bypass RLS;
--   - `anon` and `authenticated` (publishable key, an app user's JWT): nothing, whatever other
--     policy is added on storage.objects later.

-- 1. Private bucket, and only what the backup workflow uploads: GPG files (sent by the AWS CLI as
--    application/octet-stream), at most 50 MB each (the largest backup is a few MB; the bucket
--    limit cannot exceed the project's global upload limit).
update storage.buckets
set
  public = false,
  file_size_limit = 50 * 1024 * 1024,
  allowed_mime_types = array['application/octet-stream', 'application/pgp-encrypted']
where id = 'backups';

-- 2. RLS is on and no policy grants anything today, so clients are already refused. A RESTRICTIVE
--    policy is AND-ed with every permissive one: even a broad policy added later ("authenticated
--    can read storage.objects") will not open the backups.
drop policy if exists "backups: no client access" on storage.objects;
create policy "backups: no client access"
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'backups')
  with check (bucket_id <> 'backups');
