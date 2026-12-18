/**
 * Which catalogue tags say something about a traveller's taste.
 *
 * Comfort amenities (vocabulary kind `amenity`) mostly describe how complete the imported
 * hotel pages are, not the destination: 1 hotel in 7 lists a parking. They are left out of
 * every score. The amenities that describe where the place is (beach, sea view, old town)
 * are kept: they do say something about the destination.
 */
const COMFORT_AMENITIES = new Set([
  'spa',
  'piscine',
  'petit-dejeuner',
  'restaurant',
  'bar',
  'rooftop',
  'jardin',
  'sauna',
  'jacuzzi',
  'fitness',
  'golf',
  'parking',
  'animaux-acceptes',
]);

export function isComfortAmenity(slug: string): boolean {
  return COMFORT_AMENITIES.has(slug);
}
