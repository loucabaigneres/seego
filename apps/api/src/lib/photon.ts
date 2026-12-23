/**
 * Address search as the user types, via Photon (komoot, OpenStreetMap data, free, no key).
 * Nominatim (`geocoding.ts`) forbids autocompletion. The public server asks for a fair use and
 * may throttle: hence the cache here and the rate limit on the procedure.
 */

const PHOTON_URL = 'https://photon.komoot.io/api/';
const USER_AGENT = 'SeegoBot/1.0 (address autocomplete)';
const FETCH_TIMEOUT_MS = 5000;
const MAX_RESULTS = 5;
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_MAX_ENTRIES = 500;

/** Languages of the public server that we use; it answers 400 to an unsupported one. */
export const PHOTON_LANGS = ['fr', 'en', 'de'] as const;
export type PhotonLang = (typeof PHOTON_LANGS)[number];

/** `destination`: countries, regions, islands, cities and villages only, no street nor shop. */
export const PHOTON_SCOPES = ['address', 'destination'] as const;
export type PhotonScope = (typeof PHOTON_SCOPES)[number];

const DESTINATION_TAGS = [
  'place:country',
  'place:state',
  'place:region',
  'place:province',
  'place:county',
  'place:archipelago',
  'place:island',
  'place:city',
  'place:town',
  'place:municipality',
  'place:village',
  'boundary:administrative', // Corse, for one
];
/** Asked for destinations: several are often the same one (a city and its county). */
const DESTINATION_LIMIT = 10;

interface PhotonFeature {
  properties?: {
    osm_type?: string;
    osm_id?: number;
    type?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    postcode?: string;
    city?: string;
    state?: string;
    country?: string;
  };
  /** GeoJSON order: longitude first. */
  geometry?: { coordinates?: number[] };
}

export interface AddressSuggestion {
  /** OpenStreetMap object (`N3602657896`): the same place always has the same id. */
  id: string;
  name: string;
  address: string;
  city: string | null;
  /** Region of the place; null for a country or a region itself. */
  state: string | null;
  country: string | null;
  lat: number;
  lng: number;
}

const join = (parts: (string | null | undefined)[], separator: string) =>
  parts.filter(Boolean).join(separator);

/** `null` when the result cannot be named, identified or placed on a map. */
export function toSuggestion({ properties: p, geometry }: PhotonFeature): AddressSuggestion | null {
  const [lng, lat] = geometry?.coordinates ?? [];
  if (!p?.osm_type || !p.osm_id || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const street = join([p.housenumber, p.street], ' ');
  const name = p.name || street; // a plain address has no name
  if (!name) return null;

  const city = p.city ?? (p.type === 'city' ? name : null);
  return {
    id: `${p.osm_type}${p.osm_id}`,
    name,
    address: join([street, join([p.postcode, city], ' '), p.country], ', '),
    city,
    state: p.state ?? null,
    country: p.country ?? null,
    lat,
    lng,
  };
}

/** Same name, region and country: one destination. Without a country it cannot be saved. */
function distinctDestinations(found: AddressSuggestion[]) {
  const byLabel = new Map<string, AddressSuggestion>();
  for (const s of found) {
    const label = join([s.name, s.state, s.country], '|');
    if (s.country && !byLabel.has(label)) byLabel.set(label, s);
  }
  return [...byLabel.values()].slice(0, MAX_RESULTS);
}

// shortcut: one cache per API instance, move to a shared store (Redis) before running several.
const cache = new Map<string, { suggestions: AddressSuggestion[]; expiresAt: number }>();

/** Throws when Photon is unreachable or refuses, so that a failure is not shown as "no result". */
export async function searchAddresses(
  q: string,
  lang: PhotonLang,
  scope: PhotonScope = 'address',
): Promise<AddressSuggestion[]> {
  const key = `${scope}:${lang}:${q.trim().replace(/\s+/g, ' ').toLowerCase()}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.suggestions;

  const isDestination = scope === 'destination';
  const limit = isDestination ? DESTINATION_LIMIT : MAX_RESULTS;
  const params = new URLSearchParams({ q, lang, limit: String(limit) });
  if (isDestination) for (const tag of DESTINATION_TAGS) params.append('osm_tag', tag);
  const response = await fetch(`${PHOTON_URL}?${params}`, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Photon answered ${response.status}`);

  const data = (await response.json()) as { features?: PhotonFeature[] };
  if (!Array.isArray(data.features)) throw new Error('Photon answered without features');
  const found = data.features.map(toSuggestion).filter((s) => s !== null);
  const suggestions = isDestination ? distinctDestinations(found) : found;

  cache.delete(key); // a refreshed entry goes back to the end, the oldest one leaves first
  if (cache.size >= CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(key, { suggestions, expiresAt: Date.now() + CACHE_TTL_MS });
  return suggestions;
}
