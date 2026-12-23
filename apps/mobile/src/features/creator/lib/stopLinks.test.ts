import { parseLink, shortUrl } from './stopLinks';

describe('parseLink', () => {
  it.each([
    ['https://maps.app.goo.gl/abc', 'google_maps'],
    ['https://www.google.fr/maps/place/Sorbillo', 'google_maps'],
    ['https://maps.google.com/?q=x', 'google_maps'],
    ['https://www.google.com/search?q=maps', 'website'],
    ['https://www.booking.com/hotel/it/x.fr.html', 'booking'],
    ['https://notbooking.com/hotel', 'website'],
    ['https://booking.com.evil.io/hotel', 'website'],
    ['https://www.thefork.fr/restaurant/x', 'reservation'],
    ['https://www.opentable.co.uk/r/x', 'reservation'],
    ['https://www.getyourguide.com/naples-l162/x-t1/', 'reservation'],
    ['https://sorbillo.it', 'website'],
  ])('knows the type of %s', (url, type) => expect(parseLink(url)?.type).toBe(type));

  it.each([
    ['https://www.booking.com/hotel/it/x.html?aid=123', true],
    ['https://thefork.fr/restaurant/x?lang=fr&ref=lea', true],
    ['https://www.awin1.com/cread.php?x=1', true],
    ['https://www.booking.com/hotel/it/x.html?aid=', false],
    ['https://sorbillo.it/?prefix=ref', false],
    ['https://sorbillo.it/ref=1', false],
  ])('tells whether %s is affiliated', (url, isAffiliate) =>
    expect(parseLink(url)?.isAffiliate).toBe(isAffiliate),
  );

  it('takes the address out of a shared text and adds a missing https', () => {
    expect(parseLink('Pizzeria Sorbillo https://maps.app.goo.gl/abc')?.url).toBe(
      'https://maps.app.goo.gl/abc',
    );
    expect(parseLink(' sorbillo.it/menu ')?.url).toBe('https://sorbillo.it/menu');
  });

  it.each(['', 'sorbillo', 'une pizza', 'javascript:alert(1)', 'https://user@evil.io'])(
    'refuses « %s »',
    (text) => expect(parseLink(text)).toBeNull(),
  );
});

it('shortens an address', () => {
  expect(shortUrl('https://www.thefork.fr/x')).toBe('thefork.fr/x');
});
