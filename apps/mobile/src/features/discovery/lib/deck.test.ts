import { appendCards, DECK_SIZE, visibleCards, withoutCity } from './deck';
import type { DiscoveryPlace } from './discovery-place';

const card = (id: string, cityId = 1) => ({ id, cityId }) as DiscoveryPlace;
const ids = (places: DiscoveryPlace[]) => places.map((place) => place.id);

describe('appendCards', () => {
  it('adds the new cards at the end', () => {
    expect(ids(appendCards([card('a'), card('b')], [card('c')]))).toEqual(['a', 'b', 'c']);
  });

  it('never adds a card already in the deck', () => {
    expect(ids(appendCards([card('a'), card('b')], [card('b'), card('c')]))).toEqual([
      'a',
      'b',
      'c',
    ]);
  });
});

describe('withoutCity', () => {
  it('removes every card of the city, in order', () => {
    const deck = [card('a', 1), card('b', 2), card('c', 1), card('d', 3)];
    expect(ids(withoutCity(deck, 1))).toEqual(['b', 'd']);
  });
});

describe('visibleCards', () => {
  it('shows the first cards of the deck', () => {
    const deck = ['a', 'b', 'c', 'd', 'e'].map((id) => card(id));
    expect(visibleCards(deck)).toHaveLength(DECK_SIZE);
    expect(ids(visibleCards(deck))).toEqual(['a', 'b', 'c']);
  });
});
