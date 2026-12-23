import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { searchAddresses, toSuggestion } from './photon.js';

// Shortened answers of the real API.
const septime = {
  properties: {
    osm_type: 'N',
    osm_id: 3602657896,
    type: 'house',
    housenumber: '80',
    name: 'Septime',
    street: 'Rue de Charonne',
    city: 'Paris',
    country: 'France',
    postcode: '75011',
  },
  geometry: { coordinates: [2.3809558, 48.8536026] },
};
const rivoli = {
  properties: {
    osm_type: 'N',
    osm_id: 703432291,
    type: 'house',
    housenumber: '10',
    street: 'Rue de Rivoli',
    city: 'Paris',
    country: 'France',
    postcode: '75004',
  },
  geometry: { coordinates: [2.3604077, 48.8554814] },
};
const rome = {
  properties: { osm_type: 'R', osm_id: 41485, type: 'city', name: 'Rome', country: 'Italie' },
  geometry: { coordinates: [12.4829321, 41.8933203] },
};

describe('toSuggestion', () => {
  it('maps a named place', () => {
    expect(toSuggestion(septime)).toEqual({
      id: 'N3602657896',
      name: 'Septime',
      address: '80 Rue de Charonne, 75011 Paris, France',
      city: 'Paris',
      state: null,
      country: 'France',
      lat: 48.8536026,
      lng: 2.3809558,
    });
  });

  it('names a plain address after its street', () => {
    expect(toSuggestion(rivoli)).toMatchObject({
      name: '10 Rue de Rivoli',
      address: '10 Rue de Rivoli, 75004 Paris, France',
    });
  });

  it('uses the name of a city as its city', () => {
    expect(toSuggestion(rome)).toMatchObject({
      name: 'Rome',
      address: 'Rome, Italie',
      city: 'Rome',
    });
  });

  it('leaves out what is missing', () => {
    expect(
      toSuggestion({
        properties: { osm_type: 'W', osm_id: 1, name: 'Mont Blanc' },
        geometry: { coordinates: [6.86, 45.83] },
      }),
    ).toMatchObject({ name: 'Mont Blanc', address: '', city: null, country: null });
  });

  it.each([
    ['no name nor street', { ...rome, properties: { osm_type: 'R', osm_id: 1 } }],
    ['no OSM id', { ...rome, properties: { name: 'Rome' } }],
    ['no coordinates', { properties: rome.properties }],
    ['invalid coordinates', { ...rome, geometry: { coordinates: [12.4] } }],
  ])('skips a result with %s', (_, feature) => {
    expect(toSuggestion(feature)).toBeNull();
  });
});

describe('searchAddresses', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => Response.json({ features: [septime] }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('asks Photon with the query and the language', async () => {
    const found = await searchAddresses('café & thé', 'en');
    expect(found.map((s) => s.name)).toEqual(['Septime']);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get('q')).toBe('café & thé');
    expect(url.searchParams.get('lang')).toBe('en');
  });

  it('keeps one suggestion per destination, apart from the addresses', async () => {
    const naples = (osm_id: number, type: string, country?: string) => ({
      properties: { osm_type: 'R', osm_id, type, name: 'Naples', state: 'Campanie', country },
      geometry: { coordinates: [14.25, 40.83] },
    });
    fetchMock.mockResolvedValueOnce(
      Response.json({
        features: [naples(1, 'city', 'Italie'), naples(2, 'county', 'Italie'), naples(3, 'city')],
      }),
    );
    const found = await searchAddresses('naples', 'fr', 'destination');
    expect(found).toMatchObject([{ id: 'R1', state: 'Campanie', country: 'Italie' }]);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.getAll('osm_tag')).toContain('place:country');

    await searchAddresses('naples', 'fr'); // not from the cache of the destinations
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(String(fetchMock.mock.calls[1][0])).searchParams.has('osm_tag')).toBe(false);
  });

  it('answers the same query from the cache, until it expires', async () => {
    await searchAddresses('Cache  Paris', 'fr');
    await searchAddresses('cache paris', 'fr');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await searchAddresses('cache paris', 'en');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(5 * 60_000);
    await searchAddresses('cache paris', 'fr');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('throws when Photon fails, and does not cache the failure', async () => {
    fetchMock.mockResolvedValueOnce(new Response('slow down', { status: 429 }));
    await expect(searchAddresses('panne', 'fr')).rejects.toThrow('429');
    await expect(searchAddresses('panne', 'fr')).resolves.toHaveLength(1);
  });

  it('throws on an unexpected answer', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ message: 'maintenance' }));
    await expect(searchAddresses('inattendu', 'fr')).rejects.toThrow();
  });
});
