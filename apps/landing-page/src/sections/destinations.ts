import type { Place } from '../components/globe/geometry';
import type { Messages } from '../i18n/messages';

type CityId = keyof Messages['journey']['cities'];
type CountryId = keyof Messages['journey']['countries'];
export type Destination = Place & { id: CityId; country: CountryId };

/**
 * Every city of the Seego catalogue (the `cities` that have active places), on its real city
 * centre. Ordered by catalogue size: when names would overlap on the globe, the first ones win.
 * Keep in step with the catalogue when a city is added.
 */
export const DESTINATIONS: Destination[] = [
  { id: 'annecy', country: 'france', lat: 45.899, lon: 6.129 },
  { id: 'lisbon', country: 'portugal', lat: 38.722, lon: -9.139 },
  { id: 'berlin', country: 'germany', lat: 52.52, lon: 13.405 },
  { id: 'naples', country: 'italy', lat: 40.852, lon: 14.268 },
  { id: 'paris', country: 'france', lat: 48.857, lon: 2.352 },
  { id: 'venice', country: 'italy', lat: 45.438, lon: 12.335 },
  { id: 'madrid', country: 'spain', lat: 40.417, lon: -3.704 },
  { id: 'marseille', country: 'france', lat: 43.296, lon: 5.37 },
  { id: 'rome', country: 'italy', lat: 41.903, lon: 12.496 },
  { id: 'marbella', country: 'spain', lat: 36.51, lon: -4.883 },
  { id: 'lille', country: 'france', lat: 50.629, lon: 3.057 },
  { id: 'milan', country: 'italy', lat: 45.464, lon: 9.19 },
  { id: 'london', country: 'uk', lat: 51.507, lon: -0.128 },
  { id: 'bordeaux', country: 'france', lat: 44.838, lon: -0.579 },
  { id: 'malaga', country: 'spain', lat: 36.721, lon: -4.421 },
  { id: 'porto', country: 'portugal', lat: 41.15, lon: -8.611 },
  { id: 'lyon', country: 'france', lat: 45.764, lon: 4.836 },
  { id: 'palermo', country: 'italy', lat: 38.116, lon: 13.361 },
  { id: 'palma', country: 'spain', lat: 39.57, lon: 2.65 },
  { id: 'nice', country: 'france', lat: 43.71, lon: 7.262 },
  { id: 'florence', country: 'italy', lat: 43.77, lon: 11.256 },
  { id: 'athens', country: 'greece', lat: 37.984, lon: 23.728 },
  { id: 'valencia', country: 'spain', lat: 39.47, lon: -0.376 },
  { id: 'ibiza', country: 'spain', lat: 38.907, lon: 1.421 },
  { id: 'barcelona', country: 'spain', lat: 41.385, lon: 2.173 },
  { id: 'dubrovnik', country: 'croatia', lat: 42.65, lon: 18.094 },
  { id: 'seville', country: 'spain', lat: 37.389, lon: -5.984 },
  { id: 'biarritz', country: 'france', lat: 43.483, lon: -1.559 },
  { id: 'split', country: 'croatia', lat: 43.508, lon: 16.44 },
  { id: 'munich', country: 'germany', lat: 48.135, lon: 11.582 },
  { id: 'santorini', country: 'greece', lat: 36.417, lon: 25.432 },
  { id: 'bayonne', country: 'france', lat: 43.493, lon: -1.475 },
  { id: 'ajaccio', country: 'france', lat: 41.919, lon: 8.739 },
  { id: 'mykonos', country: 'greece', lat: 37.446, lon: 25.329 },
  { id: 'valenceFr', country: 'france', lat: 44.933, lon: 4.892 },
];

/** Where the globe opens: centred on the catalogue (southern and western Europe). */
export const HOME_VIEW: Place = { lat: 44, lon: 8 };

/** `west` is the compass letter for west in the current language ("O" in French, "W" in English). */
export function formatCoords({ lat, lon }: Place, west: string) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : west;
  return `${Math.abs(lat).toFixed(2)}° ${ns}  ${Math.abs(lon).toFixed(2)}° ${ew}`;
}
