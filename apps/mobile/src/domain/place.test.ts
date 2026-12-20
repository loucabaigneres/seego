import {
  bookingTarget,
  categoryMeta,
  cleanDescription,
  countryFlag,
  formatDistance,
  offerHost,
  parseWktPoint,
  placeCategory,
  placePhotos,
  placePrice,
  placeSubcategories,
} from './place';

describe('offerHost', () => {
  it('returns the host without www', () => {
    expect(offerHost('https://www.booking.com/hotel/fr/x.html?a=1')).toBe('booking.com');
    expect(offerHost('https://getyourguide.fr/tour')).toBe('getyourguide.fr');
  });

  it('returns null for missing or invalid URLs', () => {
    expect(offerHost(null)).toBeNull();
    expect(offerHost('')).toBeNull();
    expect(offerHost('pas une url')).toBeNull();
  });
});

describe('categoryMeta', () => {
  it('returns the meta of a known category', () => {
    expect(categoryMeta('restaurant').label).toBe('Restaurant');
    expect(categoryMeta('activité').another).toBe('une autre activité');
  });

  it('falls back to a neutral meta for unknown or missing categories', () => {
    expect(categoryMeta('musée').label).toBe('musée');
    expect(categoryMeta(null).label).toBe('Lieu');
    expect(categoryMeta(undefined).another).toBe('un autre lieu');
  });
});

describe('cleanDescription', () => {
  it('removes markdown emphasis and trims', () => {
    expect(cleanDescription('  **Super** *spot*  ')).toBe('Super spot');
  });

  it('handles empty values', () => {
    expect(cleanDescription(null)).toBe('');
  });
});

describe('parseWktPoint', () => {
  it('parses a POINT(lng lat) string', () => {
    expect(parseWktPoint('POINT(2.3522 48.8566)')).toEqual({
      latitude: 48.8566,
      longitude: 2.3522,
    });
  });

  it('parses negative coordinates and loose spacing', () => {
    expect(parseWktPoint('point ( -9.1393  38.7223 )')).toEqual({
      latitude: 38.7223,
      longitude: -9.1393,
    });
  });

  it('returns null for missing or malformed values', () => {
    expect(parseWktPoint(null)).toBeNull();
    expect(parseWktPoint('LINESTRING(0 0, 1 1)')).toBeNull();
  });
});

describe('placePhotos', () => {
  it('puts the main photo first and removes duplicates and empty values', () => {
    expect(placePhotos({ mainMediaUrl: 'a.jpg', carousselUrls: ['b.jpg', 'a.jpg', ''] })).toEqual([
      'a.jpg',
      'b.jpg',
    ]);
  });

  it('handles a place without photos', () => {
    expect(placePhotos({ mainMediaUrl: null, carousselUrls: null })).toEqual([]);
  });
});

describe('countryFlag', () => {
  it('returns the flag of a known country', () => {
    expect(countryFlag('Italie')).toBe('🇮🇹');
  });

  it('returns an empty string for unknown or missing countries', () => {
    expect(countryFlag('Atlantide')).toBe('');
    expect(countryFlag(null)).toBe('');
  });
});

describe('formatDistance', () => {
  it('shows metres under 1 km and French decimals above', () => {
    expect(formatDistance(0.85)).toBe('850 m');
    expect(formatDistance(1.24)).toBe('1,2 km');
  });
});

describe('placePrice', () => {
  it('reads the price tag', () => {
    expect(placePrice({ tags: { price: ' €€ ' } })).toBe('€€');
  });

  it('returns null when the tag is missing, blank or not a string', () => {
    expect(placePrice({ tags: null })).toBeNull();
    expect(placePrice({ tags: { price: '  ' } })).toBeNull();
    expect(placePrice({ tags: { price: 3 } })).toBeNull();
  });
});

describe('placeCategory', () => {
  it('reads the category tag', () => {
    expect(placeCategory({ tags: { category: 'restaurant' } })).toBe('restaurant');
  });

  it('returns null when the tag is missing, empty or not a string', () => {
    expect(placeCategory({ tags: null })).toBeNull();
    expect(placeCategory({ tags: { category: '' } })).toBeNull();
    expect(placeCategory({ tags: { category: 42 } })).toBeNull();
  });
});

describe('placeSubcategories', () => {
  it('keeps only the non-empty strings', () => {
    expect(
      placeSubcategories({ tags: { subcategory: ['plage', 3, '', 'coucher de soleil'] } }),
    ).toEqual(['plage', 'coucher de soleil']);
  });

  it('returns an empty list when the tag is missing or not a list', () => {
    expect(placeSubcategories({ tags: null })).toEqual([]);
    expect(placeSubcategories({ tags: { subcategory: 'plage' } })).toEqual([]);
  });
});

describe('bookingTarget', () => {
  const booking = 'https://www.booking.com/hotel/it/lunetta.fr.html';
  const affiliate = `https://www.dpbolvw.net/click-1-2?url=${encodeURIComponent(booking)}`;

  it('opens the partner link and shows the place’s own site', () => {
    expect(bookingTarget({ url: booking, bookingUrl: affiliate })).toEqual({
      href: affiliate,
      partner: true,
      host: 'booking.com',
    });
  });

  it('opens the place’s page when the booking link is the same or missing', () => {
    expect(bookingTarget({ url: booking, bookingUrl: booking })).toEqual({
      href: booking,
      partner: false,
      host: 'booking.com',
    });
    expect(bookingTarget({ url: booking })).toEqual({
      href: booking,
      partner: false,
      host: 'booking.com',
    });
  });

  it('has nothing to open without any link', () => {
    expect(bookingTarget({ url: null, bookingUrl: null })).toBeNull();
  });
});
