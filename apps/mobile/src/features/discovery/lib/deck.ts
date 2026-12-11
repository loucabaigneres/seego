import type { DiscoveryPlace } from './discovery-place';

/** Cards rendered on top of each other, and kept waiting in the deck. */
export const DECK_SIZE = 3;

/** Adds the cards the server sent at the end of the deck, never twice the same. */
export function appendCards(deck: DiscoveryPlace[], cards: DiscoveryPlace[]): DiscoveryPlace[] {
  const ids = new Set(deck.map((place) => place.id));
  return [...deck, ...cards.filter((card) => !ids.has(card.id))];
}

/** The deck without the cards of a city the user turned down ("Pas cette ville"). */
export function withoutCity(deck: DiscoveryPlace[], cityId: number): DiscoveryPlace[] {
  return deck.filter((place) => place.cityId !== cityId);
}

/** The cards on screen, top card first. */
export function visibleCards(deck: DiscoveryPlace[]): DiscoveryPlace[] {
  return deck.slice(0, DECK_SIZE);
}
