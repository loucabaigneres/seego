import {
  durationLabel,
  formatCount,
  offeredLabel,
  routeStops,
  transportsLabel,
} from './publicTrip';

it.each([
  [0, '0'],
  [999, '999'],
  [2000, '2 k'],
  [18_460, '18,4 k'],
  [999_999, '999,9 k'],
  [1_250_000, '1,2 M'],
])('shortens %d', (count, label) => {
  expect(formatCount(count)).toBe(label);
});

it('counts days and nights', () => {
  expect(durationLabel(1)).toBe('1 jour');
  expect(durationLabel(2)).toBe('2 jours · 1 nuit');
  expect(offeredLabel(0)).toBe('Aucun jour offert');
  expect(offeredLabel(2)).toBe('2 jours offerts');
});

it('lists the transports in a sentence', () => {
  expect(transportsLabel(['ferry', 'train'])).toBe('Train et ferry');
  expect(transportsLabel(['walk', 'ferry', 'train'])).toBe('Train, ferry et à pied');
  expect(transportsLabel([])).toBe('');
});

it('draws the route without repeats in a row nor untitled days', () => {
  const days = ['Naples', 'Naples', null, 'Capri', 'Naples'].map((title) => ({ title }));
  expect(routeStops(days)).toEqual(['Naples', 'Capri', 'Naples']);
});
