import type { Messages } from '../../messages';

export const journey: Messages['journey'] = {
  logbook: 'Flight log',
  stop: 'Stop',
  cta: 'Board with Seego',
  west: 'W',
  stops: {
    paris: {
      name: 'Paris',
      country: 'France',
      tagline: 'Point of departure. You swipe, we map out the route.',
    },
    lisbon: {
      name: 'Lisbon',
      country: 'Portugal',
      tagline: 'Tram 28, miradouros and pastéis de nata.',
    },
    reykjavik: {
      name: 'Reykjavik',
      country: 'Iceland',
      tagline: 'Northern lights and steaming lagoons.',
    },
    rome: {
      name: 'Rome',
      country: 'Italy',
      tagline: 'The Colosseum, Trastevere’s alleys and gelato.',
    },
  },
};
