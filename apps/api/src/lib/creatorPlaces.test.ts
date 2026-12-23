import { describe, expect, it } from 'vitest';
import { catalogueSource } from './creatorPlaces.js';

describe('catalogueSource', () => {
  it.each([
    [
      'https://www.booking.com/hotel/it/artemisia-domus.en-gb.html?aid=123&label=x',
      { source: 'booking', key: '/hotel/it/artemisia-domus.' },
    ],
    [
      'https://www.yelp.fr/biz/wine-caf%C3%A8-napoli?osq=wine',
      { source: 'yelp', key: '/biz/wine-caf%C3%A8-napoli?' },
    ],
    [
      'https://www.getyourguide.fr/naples-l162/visite-guidee-t1337485/?partner_id=9',
      { source: 'getyourguide', key: '-t1337485/' },
    ],
    [
      'https://guide.michelin.com/en/ile-de-france/paris/restaurant/sormani',
      { source: 'michelin', key: '/restaurant/sormani/' },
    ],
  ])('reads %s', (url, expected) => expect(catalogueSource(url)).toEqual(expected));

  it.each([
    'https://www.booking.com/Share-abc123',
    'https://www.booking.com/city/it/naples.html',
    'https://notbooking.com/hotel/it/artemisia-domus.html',
    'https://maps.app.goo.gl/abc',
    'not a link',
  ])('knows no place behind %s', (url) => expect(catalogueSource(url)).toBeNull());
});
