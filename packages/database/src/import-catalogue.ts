/* eslint-disable no-console -- script lancé à la main : le rapport s'affiche en console */
import 'dotenv/config';
import { readFileSync } from 'fs';
import path from 'path';
import { CITY_PROFILES, upsertCityProfiles } from './catalogue/cityProfiles.js';
import { createClient } from './index.js';
import {
  CatalogueExportError,
  importCatalogueExport,
  isCatalogueExport,
} from './catalogue/importExport.js';

/**
 * Importe (ou resynchronise) le catalogue depuis un export JSON du dashboard de données.
 * Les lieux sont rapprochés par `external_id` : relancer l'import met à jour sans doublon.
 *
 * Usage (chemin relatif à packages/database) :
 *   pnpm --filter @seego/database db:import-catalogue imports/<export>.json --dry-run
 *   pnpm --filter @seego/database db:import-catalogue imports/<export>.json --confirm
 *
 * Options :
 *   --dry-run             fait tout dans la transaction, affiche le rapport puis annule
 *   --confirm             obligatoire pour écrire sur une base qui n'est pas locale
 *   --deactivate-missing  masque les lieux du dashboard absents de l'export (synchro complète)
 *   --allow-new-cities    crée les villes absentes de la base au lieu de s'arrêter
 */

const args = process.argv.slice(2);
const file = args.find((arg) => !arg.startsWith('--'));
const dryRun = args.includes('--dry-run');
const confirmed = args.includes('--confirm');
const deactivateMissing = args.includes('--deactivate-missing');
const allowNewCities = args.includes('--allow-new-cities');

if (!file) {
  console.error('Usage : db:import-catalogue <export.json> [--dry-run | --confirm] [options]');
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL environment variable is not set.');
  process.exit(1);
}

const host = new URL(url).host;
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);

console.log(`Base visée : ${host}${isLocal ? ' (locale)' : ' (DISTANTE)'}`);
console.log(dryRun ? 'Mode : dry-run, rien ne sera écrit.' : 'Mode : écriture réelle.');
console.log(`Fichier : ${path.resolve(file)}\n`);

if (!dryRun && !isLocal && !confirmed) {
  console.error('Base distante : relance avec --confirm pour écrire (ou --dry-run pour simuler).');
  process.exit(1);
}

const data: unknown = JSON.parse(readFileSync(file, 'utf-8'));
if (!isCatalogueExport(data)) {
  console.error('Format inconnu : attendu { exported_at, tables: { places, ... } }.');
  process.exit(1);
}

class DryRunRollback extends Error {}

const db = createClient(url);

try {
  await db.transaction(async (tx) => {
    const r = await importCatalogueExport(tx, data, { deactivateMissing, allowNewCities });
    console.log(`Export du ${r.exportedAt ?? 'date inconnue'}`);
    console.log(`  lieux créés              ${r.placesInserted}`);
    console.log(`  lieux mis à jour         ${r.placesUpdated}`);
    console.log(`  lieux masqués            ${r.placesDeactivated}`);
    console.log(`  liens partenaires        ${r.affiliateLinks}`);
    console.log(`  détails écrits           ${r.details}`);
    console.log(`  prix ajoutés             ${r.prices}`);
    console.log(`  vocabulaire              ${r.vocabulary}`);
    if (r.newCities.length > 0) {
      // Profil (climat, budget, trajets) des nouvelles villes, s'il est déjà dans cityProfiles.ts.
      await upsertCityProfiles(tx);
      const known = new Set(CITY_PROFILES.map((c) => `${c.name} (${c.country})`));
      const noProfile = r.newCities.filter((c) => !known.has(c));
      console.log(`  villes créées            ${r.newCities.length}`);
      if (noProfile.length > 0) {
        console.log(`  ⚠️  sans profil, à ajouter à cityProfiles.ts : ${noProfile.join(', ')}`);
      }
    }
    if (dryRun) throw new DryRunRollback();
  });
  console.log('\nImport appliqué.');
  process.exit(0);
} catch (error) {
  if (error instanceof DryRunRollback) {
    console.log('\n[dry-run] Transaction annulée : rien n’a été écrit.');
    process.exit(0);
  }
  if (error instanceof CatalogueExportError) {
    console.error(`\nExport refusé, rien n'a été écrit.\n${error.message}`);
    process.exit(1);
  }
  console.error('\nÉchec, transaction annulée :', error instanceof Error ? error.message : error);
  process.exit(1);
}
