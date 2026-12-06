-- Test of cleanup-guest-trips.sql: builds fixtures, runs the cleanup twice, checks the result,
-- then rolls everything back (nothing stays in the database). Local database only:
--   docker cp packages/database/sql/cleanup-guest-trips.sql seego_db:/tmp/cleanup.sql
--   docker cp packages/database/sql/cleanup-guest-trips.test.sql seego_db:/tmp/test.sql
--   docker exec seego_db psql -U admin -d seego -q -v cleanup=/tmp/cleanup.sql -f /tmp/test.sql
-- Expected last line: NOTICE:  ALL CHECKS PASSED
\set ON_ERROR_STOP on
BEGIN;

-- Fixtures ------------------------------------------------------------------------------------
-- A: 'guest' trip with days, activities, onboarding, member  -> deleted with everything
-- B: 'guest' trip with a payment, personal answers           -> kept, anonymised
-- C: 'guest' trip with a generated document                  -> kept, anonymised
-- D: trip of a real guest id (guest_<uuid>) with health data -> untouched
-- E: trip of an account with a day                           -> untouched
INSERT INTO trip (id, user_id, medical_conditions, ages, dietary_restrictions) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', 'guest', 'asthma', '[30]', 'vegan'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'guest', 'pregnancy', '[25]', NULL),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'guest', NULL, '[40]', NULL),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'guest_11111111-2222-4333-8444-555555555555', 'asthma', '[30]', NULL),
  ('aaaaaaaa-0000-4000-8000-000000000005', (SELECT id FROM "user" LIMIT 1), 'asthma', '[30]', NULL);

INSERT INTO trip_day (id, trip_id, day_index) VALUES
  ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 0),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 1),
  ('bbbbbbbb-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000002', 0),
  ('bbbbbbbb-0000-4000-8000-000000000005', 'aaaaaaaa-0000-4000-8000-000000000005', 0);

INSERT INTO activity (trip_day_id, title, order_index) VALUES
  ('bbbbbbbb-0000-4000-8000-000000000001', 'liked', 0),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'planned', 0),
  ('bbbbbbbb-0000-4000-8000-000000000003', 'kept', 0),
  ('bbbbbbbb-0000-4000-8000-000000000005', 'account', 0);

INSERT INTO user_onboarding (trip_id) VALUES ('aaaaaaaa-0000-4000-8000-000000000001');
INSERT INTO trip_members (trip_id, user_id) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', (SELECT id FROM "user" LIMIT 1));
INSERT INTO payment_transaction (user_id, trip_id, amount) VALUES
  ('guest', 'aaaaaaaa-0000-4000-8000-000000000002', 500);
INSERT INTO generated_document (trip_id, s3_object_key, doc_type) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000003', 'key', 'free_summary');

INSERT INTO swipe (user_id, discovery_content_id, direction)
SELECT 'guest', id, 'like' FROM places LIMIT 3;
INSERT INTO swipe (user_id, discovery_content_id, direction)
SELECT 'guest_11111111-2222-4333-8444-555555555555', id, 'like' FROM places LIMIT 2;

-- Cleanup, twice (must be idempotent) ------------------------------------------------------------
\i :cleanup
\i :cleanup

-- Checks ----------------------------------------------------------------------------------------
DO $$
DECLARE
  n integer;
BEGIN
  SELECT count(*) INTO n FROM trip WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001';
  IF n <> 0 THEN RAISE EXCEPTION 'A should be deleted'; END IF;
  SELECT count(*) INTO n FROM trip_day WHERE trip_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  IF n <> 0 THEN RAISE EXCEPTION 'A days should be deleted'; END IF;
  SELECT count(*) INTO n FROM activity WHERE trip_day_id IN (
    'bbbbbbbb-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002');
  IF n <> 0 THEN RAISE EXCEPTION 'A activities should be deleted'; END IF;
  SELECT count(*) INTO n FROM user_onboarding WHERE trip_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  IF n <> 0 THEN RAISE EXCEPTION 'A onboarding should cascade'; END IF;
  SELECT count(*) INTO n FROM trip_members WHERE trip_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  IF n <> 0 THEN RAISE EXCEPTION 'A members should cascade'; END IF;

  SELECT count(*) INTO n FROM trip
  WHERE id IN ('aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000003')
    AND ages IS NULL AND medical_conditions IS NULL AND dietary_restrictions IS NULL;
  IF n <> 2 THEN RAISE EXCEPTION 'B and C should be kept and anonymised (got %)', n; END IF;
  SELECT count(*) INTO n FROM activity WHERE trip_day_id = 'bbbbbbbb-0000-4000-8000-000000000003';
  IF n <> 1 THEN RAISE EXCEPTION 'B planning should be kept'; END IF;
  SELECT count(*) INTO n FROM payment_transaction WHERE trip_id = 'aaaaaaaa-0000-4000-8000-000000000002';
  IF n <> 1 THEN RAISE EXCEPTION 'B payment should be kept'; END IF;

  SELECT count(*) INTO n FROM trip
  WHERE id IN ('aaaaaaaa-0000-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000005')
    AND medical_conditions = 'asthma';
  IF n <> 2 THEN RAISE EXCEPTION 'D and E should be untouched'; END IF;
  SELECT count(*) INTO n FROM activity WHERE trip_day_id = 'bbbbbbbb-0000-4000-8000-000000000005';
  IF n <> 1 THEN RAISE EXCEPTION 'E planning should be untouched'; END IF;

  SELECT count(*) INTO n FROM swipe WHERE user_id = 'guest';
  IF n <> 0 THEN RAISE EXCEPTION 'guest swipes should be deleted'; END IF;
  SELECT count(*) INTO n FROM swipe WHERE user_id = 'guest_11111111-2222-4333-8444-555555555555';
  IF n <> 2 THEN RAISE EXCEPTION 'real guest swipes should be kept'; END IF;

  RAISE NOTICE 'ALL CHECKS PASSED';
END;
$$;

ROLLBACK;
