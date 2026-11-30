-- T-886 (part 3/3 of "Sécuriser l'accès aux voyages") — cleans up the trips recorded under the
-- shared owner 'guest'.
--
-- Before T-800, `saveTrip` and `submitTripConfiguration` recorded guest trips (and their swipes)
-- under the literal user_id 'guest', the same for every guest. Since T-800 nobody can open them
-- (no caller identity matches 'guest'), and `claimGuestTrips` never moves them to an account
-- (it looks for `guest_<uuid>`). They may still hold health data (medical_conditions): we drop
-- them (GDPR data minimisation).
--
-- Run ONCE BY HAND (not a drizzle migration: a single trip was found in production on
-- 2026-11-30, none in staging), in the Supabase SQL editor of each environment, AFTER T-800 is
-- deployed there, never before: the old API keeps creating 'guest' trips. Safe to run again: a
-- later run finds nothing. Counted beforehand in production: 1 trip (2026-11-06, not a group
-- trip), 0 payment, 0 generated document, 177 swipes.
-- Paste the whole file between `BEGIN;` and `COMMIT;` so it is all or nothing (the final check
-- aborts the transaction if personal data is left). Tested by cleanup-guest-trips.test.sql.
--
-- - Trips with a payment or a generated document are not deleted (those rows have no cascade
--   and must be kept): only their travellers' personal answers are cleared.
-- - All other 'guest' trips are deleted with their days and activities (no cascade either);
--   trip_members and user_onboarding rows go with the trip (ON DELETE CASCADE).
-- - The swipes recorded under 'guest' are deleted too: they belong to nobody.

UPDATE "trip"
SET "ages" = NULL,
    "dietary_restrictions" = NULL,
    "medical_conditions" = NULL,
    "updated_at" = now()
WHERE "user_id" = 'guest'
  AND (
    EXISTS (SELECT 1 FROM "payment_transaction" p WHERE p."trip_id" = "trip"."id")
    OR EXISTS (SELECT 1 FROM "generated_document" d WHERE d."trip_id" = "trip"."id")
  )
  AND ("ages" IS NOT NULL OR "dietary_restrictions" IS NOT NULL OR "medical_conditions" IS NOT NULL);
DELETE FROM "activity"
WHERE "trip_day_id" IN (
  SELECT td."id"
  FROM "trip_day" td
  JOIN "trip" t ON t."id" = td."trip_id"
  WHERE t."user_id" = 'guest'
    AND NOT EXISTS (SELECT 1 FROM "payment_transaction" p WHERE p."trip_id" = t."id")
    AND NOT EXISTS (SELECT 1 FROM "generated_document" d WHERE d."trip_id" = t."id")
);
DELETE FROM "trip_day"
WHERE "trip_id" IN (
  SELECT t."id"
  FROM "trip" t
  WHERE t."user_id" = 'guest'
    AND NOT EXISTS (SELECT 1 FROM "payment_transaction" p WHERE p."trip_id" = t."id")
    AND NOT EXISTS (SELECT 1 FROM "generated_document" d WHERE d."trip_id" = t."id")
);
DELETE FROM "trip" t
WHERE t."user_id" = 'guest'
  AND NOT EXISTS (SELECT 1 FROM "payment_transaction" p WHERE p."trip_id" = t."id")
  AND NOT EXISTS (SELECT 1 FROM "generated_document" d WHERE d."trip_id" = t."id");
DELETE FROM "swipe" WHERE "user_id" = 'guest';
DO $$
DECLARE
  n_left integer;
BEGIN
  SELECT count(*) INTO n_left FROM "trip"
  WHERE "user_id" = 'guest'
    AND ("ages" IS NOT NULL OR "dietary_restrictions" IS NOT NULL OR "medical_conditions" IS NOT NULL);
  IF n_left > 0 THEN
    RAISE EXCEPTION 'Voyages ''guest'' : % voyage(s) gardent encore des données personnelles', n_left;
  END IF;

  SELECT count(*) INTO n_left FROM "trip" WHERE "user_id" = 'guest';
  RAISE NOTICE 'Voyages ''guest'' nettoyés : % voyage(s) gardé(s) (paiement ou document lié), anonymisé(s)', n_left;
END;
$$;
