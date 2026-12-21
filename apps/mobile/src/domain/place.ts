import { categoryColors } from '@seego/ui';

/** Category values as stored in the catalogue (`discovery_content.tags.category`). */
export type PlaceCategory = 'hotel' | 'activité' | 'restaurant';

export interface CategoryMeta {
  label: string;
  /** "un autre restaurant" — used when offering a replacement. */
  another: string;
  colors: (typeof categoryColors)[keyof typeof categoryColors];
}

const CATEGORY_META: Record<PlaceCategory, CategoryMeta> = {
  hotel: {
    label: 'Hébergement',
    another: 'un autre hébergement',
    colors: categoryColors.hotel,
  },
  activité: {
    label: 'Activité',
    another: 'une autre activité',
    colors: categoryColors.activity,
  },
  restaurant: {
    label: 'Restaurant',
    another: 'un autre restaurant',
    colors: categoryColors.restaurant,
  },
};

export function isPlaceCategory(value: unknown): value is PlaceCategory {
  return typeof value === 'string' && value in CATEGORY_META;
}

/** Display info for any category value, with a neutral fallback for unknown ones. */
export function categoryMeta(category: string | null | undefined): CategoryMeta {
  if (isPlaceCategory(category)) return CATEGORY_META[category];
  return {
    label: category || 'Lieu',
    another: 'un autre lieu',
    colors: categoryColors.other,
  };
}

/** Strips the markdown emphasis the catalogue descriptions sometimes contain. */
export function cleanDescription(description: string | null | undefined): string {
  return (description ?? '').replace(/\*+/g, '').trim();
}

export interface LatLng {
  latitude: number;
  longitude: number;
}

/** Parses a PostGIS WKT point, `POINT(lng lat)`. Returns null when absent or malformed. */
export function parseWktPoint(wkt: string | null | undefined): LatLng | null {
  if (!wkt) return null;
  const match = wkt.match(/POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i);
  if (!match) return null;

  const longitude = Number(match[1]);
  const latitude = Number(match[2]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude };
}

/** Main photo first, then the carousel, without duplicates or empty values. */
export function placePhotos(place: {
  mainMediaUrl: string | null;
  carousselUrls?: string[] | null;
}): string[] {
  const urls = [place.mainMediaUrl, ...(place.carousselUrls ?? [])];
  return [...new Set(urls.filter((url): url is string => !!url))];
}

/** Host shown under an offer link ("booking.com"), or null when the URL is missing or invalid. */
export function offerHost(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    // React Native's URL returns an empty hostname, rather than throwing, on an invalid URL.
    return new URL(url).hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

/** A place that can be booked: its own address and, when there is one, its partner link. */
export interface Bookable {
  url: string | null;
  bookingUrl?: string | null;
}

/**
 * The page to open to book a place: the partner link (affiliation, e.g. Booking via CJ) when
 * there is one, else the place's own page. `partner` tells a paid link apart, `host` is the
 * place's own site, the one shown ("booking.com"), never the tracking host.
 */
export function bookingTarget(
  place: Bookable,
): { href: string; partner: boolean; host: string | null } | null {
  const href = place.bookingUrl || place.url;
  if (!href) return null;
  return {
    href,
    partner: !!place.bookingUrl && place.bookingUrl !== place.url,
    host: offerHost(place.url),
  };
}

const COUNTRY_FLAGS: Record<string, string> = {
  France: '🇫🇷',
  Italie: '🇮🇹',
  Espagne: '🇪🇸',
  Allemagne: '🇩🇪',
  Angleterre: '🇬🇧',
  Portugal: '🇵🇹',
  Grèce: '🇬🇷',
};

/** Flag emoji for a catalogue country name ("Italie" → 🇮🇹), or '' when unknown. */
export function countryFlag(country: string | null | undefined): string {
  return (country && COUNTRY_FLAGS[country]) || '';
}

/** "850 m" under a kilometre, "1,2 km" above. */
export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1).replace('.', ',')} km`;
}

/** `tags` is an untyped jsonb column: every value is checked before use. */
export type Tagged = { tags: { [key: string]: unknown } | null };

/** `tags.category` ("hotel", "activité", "restaurant"…), or null when missing. */
export function placeCategory(place: Tagged): string | null {
  const category = place.tags?.category;
  return typeof category === 'string' && category ? category : null;
}

/** `tags.subcategory`, keeping only the string values. */
export function placeSubcategories(place: Tagged): string[] {
  const subcategories = place.tags?.subcategory;
  if (!Array.isArray(subcategories)) return [];
  return subcategories.filter((value): value is string => typeof value === 'string' && !!value);
}

/** `tags.price` ("€€", "à partir de 80 €"…), or null when missing. */
export function placePrice(place: Tagged): string | null {
  const price = place.tags?.price;
  return typeof price === 'string' && price.trim() ? price.trim() : null;
}
