import type { Messages } from '../../messages';

export const features: Messages['features'] = {
  label: 'The app',
  title: ['Three stops,', 'one journey.'],
  intro: 'What awaits you in the app, from the first swipe to arrival.',
  stop: 'Stop',
  swipe: {
    title: 'Swipe & discover',
    description:
      'Forget the 30 open tabs. Swipe right on the destinations and activities you fancy, left on the rest.',
  },
  itinerary: {
    title: 'Tailor-made itinerary',
    description:
      'From your favourites, Seego puts together a day-by-day itinerary, optimised and ready to go.',
    alt: 'The Colosseum in Rome at dusk',
  },
  pocket: {
    title: 'In your pocket',
    description:
      'Map, schedule and inspiration, offline. Your whole trip travels with you, wherever you are.',
    alt: 'Two yellow trams on a street in Lisbon',
  },
};

export const phone: Messages['phone'] = {
  added: 'Added to your trip',
  addedPlace: 'Oia · Santorini',
  itinerary: 'Itinerary',
  itineraryDay: 'Day 2 · 4 stops',
  tab: 'Discover',
  like: 'Love it',
  country: 'Greece',
  city: 'Santorini',
  caption: 'Sunset over Oia, white alleys and the caldera.',
  alt: 'White and blue houses in Santorini at dusk',
};
