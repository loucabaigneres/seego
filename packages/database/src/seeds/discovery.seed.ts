/* eslint-disable no-console -- script de seed : la progression s'affiche en console */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { importCatalogueExport, isCatalogueExport } from '../catalogue/importExport.js';
import { fillCityCenters, insertLegacyPlace, type LegacyPlaceRow } from '../catalogue/write.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE_PATH = path.resolve(__dirname, '../../data.json');

type Db = ReturnType<typeof import('../index.js').createClient>;

/**
 * Importe `data.json` dans le catalogue. Deux formats sont acceptés :
 * - l'export du dashboard (`{ tables: { ... } }`) : même import que `db:import-catalogue`
 *   (upsert sur `external_id`, villes rapprochées par nom et pays) ;
 * - l'ancien format `discovery_content` (tableau), avec les mêmes règles que la migration 0007 :
 *   les lieux dont l'URL existe déjà sont ignorés.
 */
export async function seedDiscoveryContent(db: Db) {
  let raw: string;

  try {
    raw = readFileSync(DATA_FILE_PATH, 'utf-8');
  } catch {
    console.warn(`⚠️  ${DATA_FILE_PATH} not found, skipping discovery content import.`);
    return;
  }

  const data: unknown = JSON.parse(raw);

  if (isCatalogueExport(data)) {
    // Seed local : la base peut être vide, les villes sont créées (profils ajoutés ensuite).
    const report = await db.transaction((tx) =>
      importCatalogueExport(tx, data, { allowNewCities: true }),
    );
    console.log(
      `   ${report.placesInserted} lieu(x) créé(s), ${report.placesUpdated} mis à jour, ${report.affiliateLinks} lien(s) partenaire(s).`,
    );
    return;
  }

  if (!Array.isArray(data)) {
    throw new Error(
      `${DATA_FILE_PATH}: format inconnu (attendu un tableau discovery_content ou { tables: { ... } }).`,
    );
  }

  const items = data as LegacyPlaceRow[];
  let inserted = 0;
  await db.transaction(async (tx) => {
    for (const item of items) {
      if (await insertLegacyPlace(tx, item)) inserted++;
    }
    await fillCityCenters(tx);
  });
  console.log(`   ${inserted} lieu(x) ajoutés au catalogue sur ${items.length}.`);
}
