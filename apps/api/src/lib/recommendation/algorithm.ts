/**
 * Swipe-based travel destination recommendation engine (first version, kept for the clients
 * that still call `discovery.feed` / `rankCities` / `recommendation`; new clients use the
 * Bayesian model in `model.ts` through `discovery.start` / `discovery.swipe`).
 *
 * Pure, framework-agnostic logic. Given the user's swipes (each carrying its discovery item and
 * direction), it ranks candidate cities by how well they match the user's revealed preferences.
 *
 * Scoring pipeline:
 * 1. Each swipe adds a weight to its city and to its tags. Tags are weighted by their rarity in
 *    the catalogue; comfort amenities (parking, breakfast…) and the place category are ignored:
 *    they describe the imported content, not the destination.
 * 2. A city's score is its own score plus the mean tag score of its places, so a city with
 *    more places in the catalogue does not score higher.
 * 3. Veto: a city is excluded only when its skips clearly outnumber its likes.
 */

import type { DiscoveryTags } from '@seego/database';
import { isComfortAmenity } from './features.js';

export type { DiscoveryTags };

// ─── Types ────────────────────────────────────────────────────────────────────

export interface DiscoveryItem {
  id: string;
  locationName: string | null;
  url: string;
  mainMediaUrl: string;
  carousselUrls: string[] | null;
  description: string | null;
  country: string | null;
  city: string | null;
  coordinates: string | null;
  tags: DiscoveryTags | null;
}

/** A single swipe, in chronological order (oldest first). */
export interface SwipeRecord {
  item: DiscoveryItem;
  liked: boolean;
  /** Time in ms the card was shown before the swipe, or null if unknown. Not used any more. */
  viewDurationMs: number | null;
}

export interface DestinationScore {
  city: string;
  country: string;
  score: number;
  confidence: number;
  breakdown: Record<string, number>;
  itemCount: number;
  vetoed: boolean;
  skipCount: number;
}

export interface RecommendationResult {
  status: 'no_data' | 'inconclusive' | 'ok';
  totalSwipes: number;
  likes: number;
  skips: number;
  confidence: number;
  destinations: DestinationScore[];
  vetoedCities: string[];
}

type FeatureType = 'city' | 'subcategory';

// ─── Weights ──────────────────────────────────────────────────────────────────

const W: Record<FeatureType, { like: number; skip: number }> = {
  city: { like: 3.5, skip: -3.0 },
  subcategory: { like: 1.5, skip: -0.9 },
};

/** A city is vetoed after at least this many skips… */
export const VETO_MIN_SKIPS = 3;
/** …and only when its skips are at least this many times its likes. */
export const VETO_SKIP_RATIO = 3;

/** Confidence saturates at 1.0 after this many swipes. */
export const CONFIDENCE_SATURATION = 20;

// ─── Feature extraction ───────────────────────────────────────────────────────

function cityKey(item: Pick<DiscoveryItem, 'city' | 'country'>): string | null {
  return item.city ? `${item.city}|${item.country ?? ''}` : null;
}

/** Tags that describe a taste: comfort amenities are left out. */
function tasteTags(item: DiscoveryItem): string[] {
  const raw = item.tags?.subcategory;
  if (!Array.isArray(raw)) return [];
  return raw.filter((tag): tag is string => typeof tag === 'string' && !isComfortAmenity(tag));
}

/**
 * Rarity weight of each tag in the catalogue (inverse document frequency), scaled so the
 * average tag weighs 1: a tag on 1 place in 3 counts less than a tag on 1 place in 50.
 */
export function tagRarity(catalog: DiscoveryItem[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of catalog) {
    for (const tag of new Set(tasteTags(item))) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  const n = catalog.length;
  const raw = new Map([...counts].map(([tag, count]) => [tag, Math.log((n + 1) / (count + 1))]));
  const mean = raw.size ? [...raw.values()].reduce((a, b) => a + b, 0) / raw.size : 1;
  return new Map([...raw].map(([tag, value]) => [tag, mean > 0 ? value / mean : 1]));
}

function featureKey(type: FeatureType, value: string): string {
  return `${type}::${value}`;
}

// ─── Score computation ────────────────────────────────────────────────────────

/** Builds the weighted feature score map from the user's swipe history. */
export function computeScores(
  history: SwipeRecord[],
  rarity: Map<string, number> = new Map(),
): Record<string, number> {
  const scores: Record<string, number> = {};
  const bump = (key: string, value: number) => {
    scores[key] = (scores[key] ?? 0) + value;
  };

  for (const { item, liked } of history) {
    const action = liked ? 'like' : 'skip';
    const city = cityKey(item);
    if (city) bump(featureKey('city', city), W.city[action]);
    for (const tag of tasteTags(item)) {
      bump(featureKey('subcategory', tag), W.subcategory[action] * (rarity.get(tag) ?? 1));
    }
  }
  return scores;
}

/** Likes and skips of each city (by city and country: two cities can share a name). */
function countsByCity(history: SwipeRecord[]): Map<string, { likes: number; skips: number }> {
  const counts = new Map<string, { likes: number; skips: number }>();
  for (const { item, liked } of history) {
    const key = cityKey(item);
    if (!key) continue;
    const entry = counts.get(key) ?? { likes: 0, skips: 0 };
    if (liked) entry.likes++;
    else entry.skips++;
    counts.set(key, entry);
  }
  return counts;
}

/** True when the skips on a city clearly outnumber its likes. */
export function isVetoed(likes: number, skips: number): boolean {
  return skips >= VETO_MIN_SKIPS && skips >= VETO_SKIP_RATIO * likes;
}

// ─── Destination ranking ──────────────────────────────────────────────────────

/**
 * Ranks every city present in `catalog` by the user's revealed preferences.
 * Vetoed cities are kept in the result (marked `vetoed`) but pushed to the end.
 */
export function rankDestinations(
  history: SwipeRecord[],
  catalog: DiscoveryItem[],
): DestinationScore[] {
  const rarity = tagRarity(catalog);
  const scores = computeScores(history, rarity);
  const counts = countsByCity(history);
  const totalSwipes = history.length;

  const byCity = new Map<string, { city: string; country: string; items: DiscoveryItem[] }>();
  for (const item of catalog) {
    if (!item.city || !item.country) continue;
    const key = cityKey(item)!;
    let entry = byCity.get(key);
    if (!entry) {
      entry = { city: item.city, country: item.country, items: [] };
      byCity.set(key, entry);
    }
    entry.items.push(item);
  }

  const results: DestinationScore[] = [];
  for (const [key, { city, country, items }] of byCity) {
    const { likes, skips } = counts.get(key) ?? { likes: 0, skips: 0 };
    const vetoed = isVetoed(likes, skips);

    const cityScore = scores[featureKey('city', key)] ?? 0;
    let tagTotal = 0;
    for (const item of items) {
      for (const tag of tasteTags(item)) tagTotal += scores[featureKey('subcategory', tag)] ?? 0;
    }
    // Mean per place: the number of places imported for a city does not change its score.
    const tagScore = tagTotal / items.length;

    results.push({
      city,
      country,
      score: vetoed ? Number.NEGATIVE_INFINITY : cityScore + tagScore,
      confidence: Math.min(1, totalSwipes / CONFIDENCE_SATURATION),
      breakdown: { city: cityScore, subcategory: tagScore },
      itemCount: items.length,
      vetoed,
      skipCount: skips,
    });
  }

  return results.sort((a, b) => b.score - a.score);
}

// ─── Recommendation ───────────────────────────────────────────────────────────

export function recommend(
  history: SwipeRecord[],
  catalog: DiscoveryItem[],
  topN = 3,
): RecommendationResult {
  const likes = history.filter((s) => s.liked).length;
  const skips = history.length - likes;

  if (history.length === 0) {
    return {
      status: 'no_data',
      totalSwipes: 0,
      likes: 0,
      skips: 0,
      confidence: 0,
      destinations: [],
      vetoedCities: [],
    };
  }

  const ranked = rankDestinations(history, catalog);
  const valid = ranked.filter((d) => !d.vetoed);
  const vetoedCities = ranked.filter((d) => d.vetoed).map((d) => d.city);

  return {
    status: valid.some((d) => d.score > 0) ? 'ok' : 'inconclusive',
    totalSwipes: history.length,
    likes,
    skips,
    confidence: valid[0]?.confidence ?? 0,
    destinations: valid.slice(0, topN),
    vetoedCities,
  };
}
