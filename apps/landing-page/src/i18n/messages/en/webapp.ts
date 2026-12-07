import type { Messages } from '../../messages';

export const webapp: Messages['webapp'] = {
  label: 'The web app',
  title: ['Can’t wait?', 'Start swiping now.'],
  intro:
    'The mobile app is coming soon, but Seego already runs on the web. Find your next getaway from your browser, nothing to install.',
  guide: {
    title: 'Guide me',
    text: '4 quick questions (vibe, weather, company) to zero in on the best suggestions.',
  },
  surprise: {
    title: 'Surprise me',
    text: 'Feel like exploring with no filter? Swipe straight through the places in our top destinations.',
  },
  cta: 'Open the web app',
  mockup: {
    prompt: 'Like what you fancy',
    alt: 'The Colosseum in Rome at dusk, a card to swipe in the web app',
    place: 'Rome · Italy',
    title: 'The Colosseum',
    shortcuts: '← Skip · → Love it · Space: my destination',
  },
};
