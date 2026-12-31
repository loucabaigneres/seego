export type ItinItem = {
  activityId: string;
  discoveryContentId: string | null;
  title: string;
  locationName: string | null;
  description: string | null;
  coordinates: string | null;
  lat: number | null;
  lng: number | null;
  mainMediaUrl: string | null;
  category: string;
  price: string | null;
  subcategory: string[] | null;
  /** True when the user explicitly liked this place during the swipe flow. */
  liked: boolean;
  /** Price level the budget filters on, estimated when `price` is missing (`budgetLevel()`). */
  budgetLevel?: number | null;
  /** True when the place says it suits the trip's diet. */
  dietMatch?: boolean;
  /** True for a place the user imported themselves: the diet and the budget never rule it out. */
  imported?: boolean;
};

export type Intensity = 'chill' | 'balanced' | 'intense';
export type AveragePrice = 'budget' | 'mid' | 'premium';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface ScoreContext {
  targetPriceRank: number;
  interests: string[];
}
