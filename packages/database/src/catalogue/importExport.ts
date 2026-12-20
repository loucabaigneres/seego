import { type SQL, sql } from 'drizzle-orm';
import { type CatalogueExecutor, ensureCity, fillCityCenters } from './write.js';

/**
 * Import d'un export du dashboard de données, au format des tables du catalogue :
 * `{ exported_at, tables: { cities, vocabulary, places, place_details, place_prices } }`,
 * chaque ligne ayant les noms de colonnes SQL (snake_case).
 *
 * - Les lieux sont rapprochés par `external_id` (= `id` du lieu dans le dashboard) : un lieu
 *   connu est mis à jour (il garde son id Seego), un nouveau est créé avec l'id du dashboard.
 *   L'import peut donc être relancé autant de fois que voulu (synchro).
 * - Les villes sont rapprochées par nom et pays, jamais par id : les ids du dashboard et de la
 *   base ne correspondent pas.
 * - `url`, quand il diffère de `source_url`, est le lien partenaire : il va dans `affiliate_url`.
 *
 * À appeler dans une transaction : en cas d'erreur, rien ne doit rester à moitié importé.
 */

type Row = Record<string, unknown>;

export type CatalogueExport = {
  exported_at?: string;
  tables: {
    cities?: Row[];
    vocabulary?: Row[];
    places?: Row[];
    place_details?: Row[];
    place_prices?: Row[];
    [table: string]: Row[] | undefined;
  };
};

export type ImportOptions = {
  /** Crée les villes absentes de la base (sinon l'import s'arrête). Une nouvelle ville n'a pas
   * de profil (`city_profiles`) tant qu'elle n'est pas ajoutée à `cityProfiles.ts`. */
  allowNewCities?: boolean;
  /** Passe inactifs les lieux du dashboard (`external_id` renseigné) absents de l'export. */
  deactivateMissing?: boolean;
};

export type ImportReport = {
  exportedAt: string | null;
  newCities: string[];
  vocabulary: number;
  placesInserted: number;
  placesUpdated: number;
  placesDeactivated: number;
  affiliateLinks: number;
  details: number;
  prices: number;
};

export function isCatalogueExport(data: unknown): data is CatalogueExport {
  return (
    typeof data === 'object' &&
    data !== null &&
    !Array.isArray(data) &&
    typeof (data as CatalogueExport).tables === 'object' &&
    (data as CatalogueExport).tables !== null
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHUNK = 500;

/** Erreur de contenu de l'export : rien n'a été écrit. */
export class CatalogueExportError extends Error {}

function fail(title: string, items: string[]): never {
  const shown = items.slice(0, 10).join('\n  - ');
  const more = items.length > 10 ? `\n  … et ${items.length - 10} autre(s)` : '';
  throw new CatalogueExportError(`${title} (${items.length}) :\n  - ${shown}${more}`);
}

function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const v of values) (seen.has(v) ? dup : seen).add(v);
  return [...dup];
}

function chunks<T>(items: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Colonnes d'une table, dans l'ordre : l'import suit le schéma sans les lister à la main. */
async function columnsOf(db: CatalogueExecutor, table: string): Promise<string[]> {
  const rows = await db.execute<{ column_name: string }>(sql`
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = ${table}
    order by ordinal_position
  `);
  return rows.map((r) => r.column_name);
}

const ids = (cols: string[]) =>
  sql.join(
    cols.map((c) => sql.identifier(c)),
    sql`, `,
  );
const setExcluded = (cols: string[]) =>
  sql.join(
    cols.map((c) => sql`${sql.identifier(c)} = excluded.${sql.identifier(c)}`),
    sql`, `,
  );
const recordset = (table: string, rows: Row[]): SQL =>
  sql`json_populate_recordset(null::${sql.identifier(table)}, ${JSON.stringify(rows)}::json)`;

export async function importCatalogueExport(
  db: CatalogueExecutor,
  data: CatalogueExport,
  options: ImportOptions = {},
): Promise<ImportReport> {
  const exportPlaces = data.tables.places ?? [];
  const exportCities = data.tables.cities ?? [];

  // 1. Contrôles du contenu, avant toute écriture.
  const badIds = exportPlaces.filter((p) => typeof p.id !== 'string' || !UUID.test(p.id));
  if (badIds.length)
    fail(
      'Lieux sans id UUID',
      badIds.map((p) => String(p.name ?? p.id)),
    );
  const noUrl = exportPlaces.filter((p) => typeof p.source_url !== 'string' || !p.source_url);
  if (noUrl.length)
    fail(
      'Lieux sans source_url',
      noUrl.map((p) => String(p.id)),
    );
  const dupIds = duplicates(exportPlaces.map((p) => p.id as string));
  if (dupIds.length) fail('Ids de lieux en double', dupIds);
  const dupUrls = duplicates(exportPlaces.map((p) => p.source_url as string));
  if (dupUrls.length) fail('source_url en double', dupUrls);

  // 2. Villes : id du dashboard -> id de la base, par nom et pays.
  const dbCities = await db.execute<{ id: number; name: string; country: string }>(
    sql`select id, name, country from cities`,
  );
  const cityKey = (name: unknown, country: unknown) => `${String(name)}|${String(country)}`;
  const dbCityIds = new Map(dbCities.map((c) => [cityKey(c.name, c.country), c.id]));
  const cityIdMap = new Map<number, number>();
  const missingCities = exportCities.filter((c) => !dbCityIds.has(cityKey(c.name, c.country)));
  if (missingCities.length && !options.allowNewCities) {
    fail(
      'Villes absentes de la base (relancer avec --allow-new-cities pour les créer)',
      missingCities.map((c) => `${String(c.name)} (${String(c.country)})`),
    );
  }
  const newCities: string[] = [];
  for (const c of exportCities) {
    let id = dbCityIds.get(cityKey(c.name, c.country));
    if (id === undefined) {
      id = await ensureCity(db, String(c.name), String(c.country));
      newCities.push(`${String(c.name)} (${String(c.country)})`);
    }
    cityIdMap.set(Number(c.id), id);
  }
  const unknownCity = exportPlaces.filter(
    (p) => p.city_id !== null && p.city_id !== undefined && !cityIdMap.has(Number(p.city_id)),
  );
  if (unknownCity.length) {
    fail(
      'Lieux rattachés à une ville absente de l’export',
      unknownCity.map((p) => `${String(p.name)} (city_id ${String(p.city_id)})`),
    );
  }

  // 3. Un même source_url déjà en base sous un autre lieu bloquerait l'upsert : on le dit.
  const conflicts = await db.execute<{ source_url: string }>(sql`
    select p.source_url from places p
    join json_to_recordset(${JSON.stringify(
      exportPlaces.map((p) => ({ source_url: p.source_url, external_id: p.id })),
    )}::json) as e(source_url text, external_id text) on e.source_url = p.source_url
    where p.external_id is distinct from e.external_id
  `);
  if (conflicts.length) {
    fail(
      'source_url déjà utilisés en base par un autre lieu',
      conflicts.map((c) => c.source_url),
    );
  }

  // 4. Vocabulaire contrôlé.
  const vocabulary = data.tables.vocabulary ?? [];
  for (const batch of chunks(vocabulary)) {
    await db.execute(sql`
      insert into vocabulary (kind, slug, label, category, position)
      select kind, slug, label, category, position from ${recordset('vocabulary', batch)}
      on conflict (kind, slug) do update
      set label = excluded.label, category = excluded.category, position = excluded.position
    `);
  }

  // 5. Lieux : upsert sur external_id.
  const placeCols = await columnsOf(db, 'places');
  const keepOnUpdate = new Set(['id', 'external_id', 'owner_user_id', 'created_at', 'updated_at']);
  const updateCols = placeCols.filter((c) => !keepOnUpdate.has(c));
  const placeIdMap = new Map<string, string>(); // id du dashboard -> id Seego
  let placesInserted = 0;
  let placesUpdated = 0;
  let affiliateLinks = 0;
  for (const batch of chunks(exportPlaces)) {
    const rows = batch.map((p) => {
      const { url, ...rest } = p;
      const affiliate = typeof url === 'string' && url && url !== p.source_url ? url : null;
      if (affiliate) affiliateLinks++;
      return {
        ...rest,
        external_id: p.id,
        affiliate_url: affiliate,
        owner_user_id: null,
        city_id:
          p.city_id === null || p.city_id === undefined ? null : cityIdMap.get(Number(p.city_id)),
      };
    });
    const result = await db.execute<{ id: string; external_id: string; inserted: boolean }>(sql`
      insert into places (${ids(placeCols)})
      select ${ids(placeCols)} from ${recordset('places', rows)}
      on conflict (external_id) do update
      set ${setExcluded(updateCols)}, updated_at = now()
      returning id, external_id, (xmax = 0) as inserted
    `);
    for (const r of result) {
      placeIdMap.set(r.external_id, r.id);
      if (r.inserted) placesInserted++;
      else placesUpdated++;
    }
  }

  // 6. Détails : remplacés par ceux de l'export.
  const detailCols = await columnsOf(db, 'place_details');
  const exportDetails = (data.tables.place_details ?? []).filter((d) =>
    placeIdMap.has(String(d.place_id)),
  );
  let details = 0;
  for (const batch of chunks(exportDetails)) {
    const rows = batch.map((d) => ({ ...d, place_id: placeIdMap.get(String(d.place_id)) }));
    const result = await db.execute(sql`
      insert into place_details (${ids(detailCols)})
      select ${ids(detailCols)} from ${recordset('place_details', rows)}
      on conflict (place_id) do update
      set ${setExcluded(detailCols.filter((c) => c !== 'place_id'))}
    `);
    details += result.count;
  }

  // 7. Prix constatés : historique, on ajoute seulement ceux qu'on n'a pas encore.
  const exportPrices = (data.tables.place_prices ?? []).filter((p) =>
    placeIdMap.has(String(p.place_id)),
  );
  let prices = 0;
  for (const batch of chunks(exportPrices)) {
    const rows = batch.map(({ id: _id, ...p }) => ({
      ...p,
      place_id: placeIdMap.get(String(p.place_id)),
    }));
    const result = await db.execute(sql`
      insert into place_prices (place_id, checked_at, price_eur, basis, params, platform, url)
      select r.place_id, r.checked_at, r.price_eur, r.basis, r.params, r.platform, r.url
      from ${recordset('place_prices', rows)} as r
      where not exists (
        select 1 from place_prices p where p.place_id = r.place_id and p.checked_at = r.checked_at
      )
    `);
    prices += result.count;
  }

  // 8. Lieux du dashboard qui n'y sont plus : masqués, jamais supprimés (voyages, swipes).
  let placesDeactivated = 0;
  if (options.deactivateMissing) {
    const result = await db.execute(sql`
      update places set is_active = false, updated_at = now()
      where external_id is not null and is_active
        and not (external_id = any(${[...placeIdMap.keys()]}::text[]))
    `);
    placesDeactivated = result.count;
  }

  await fillCityCenters(db);

  return {
    exportedAt: data.exported_at ?? null,
    newCities,
    vocabulary: vocabulary.length,
    placesInserted,
    placesUpdated,
    placesDeactivated,
    affiliateLinks,
    details,
    prices,
  };
}
