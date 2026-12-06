import type { Messages } from '../../messages';

export const intro: Messages['intro'] = {
  eyebrow: 'The mobile app is coming soon',
  title: ['Your next', 'trip, in a single'],
  titleAccent: 'swipe.',
  scroll: 'Scroll to take off',
  cards: {
    lisbon: {
      country: 'Portugal',
      city: 'Lisbon',
      alt: 'Two yellow trams on a street in Lisbon',
    },
    rome: { country: 'Italy', city: 'Rome', alt: 'The Colosseum in Rome at dusk' },
    santorini: { country: 'Greece', city: 'Santorini', alt: 'Oia, Santorini, at dusk' },
  },
};

export const manifesto: Messages['manifesto'] = {
  label: 'Manifesto',
  text: 'Thirty open tabs, hours of comparing, and still no ticket. Seego turns the search into a game: you swipe what excites you, we map out the route.',
};
