import type { DiscoveryItem } from '../types';

/** Cards rendered on top of each other, and kept waiting in the deck. */
export const DECK_SIZE = 3;

/** Adds the cards the server sent at the end of the deck, never twice the same. */
export function appendCards(deck: DiscoveryItem[], cards: DiscoveryItem[]): DiscoveryItem[] {
  const ids = new Set(deck.map((item) => item.id));
  return [...deck, ...cards.filter((card) => !ids.has(card.id))];
}
