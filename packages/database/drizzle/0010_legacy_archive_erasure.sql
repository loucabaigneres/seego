-- L'archive legacy_discovery_content (migration 0008) reste en lecture seule, sauf pour effacer les
-- imports d'un compte supprimé (RGPD) : la suppression de compte l'autorise pour sa seule
-- transaction avec `SET LOCAL seego.legacy_erasure = 'on'` (apps/api/src/lib/account/deleteAccount.ts).
-- Les insertions, mises à jour et TRUNCATE restent toujours refusés.
CREATE OR REPLACE FUNCTION "legacy_discovery_content_read_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('seego.legacy_erasure', true) = 'on' THEN
    RETURN NULL;
  END IF;
  RAISE EXCEPTION 'legacy_discovery_content est une archive en lecture seule : on écrit dans places et place_details';
END;
$$;
