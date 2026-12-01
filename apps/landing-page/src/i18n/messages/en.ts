import type { Messages } from './fr';

/** English copy. Typed against the French reference, so a missing key fails the typecheck. */
export const en: Messages = {
  meta: {
    title: 'Seego — Spontaneous travel is coming to mobile',
    description:
      'Seego turns trip planning into a game: swipe the places you love and we build your itinerary. The mobile app is coming soon, join the waitlist.',
  },
  header: {
    cta: 'Notify me',
    language: 'Language',
  },
  sections: {
    top: 'Home',
    manifeste: 'Manifesto',
    voyage: 'The journey',
    escales: 'The app',
    webapp: 'The web app',
    departs: 'Departures',
    avis: 'Your say',
    decollage: 'Take-off',
    faq: 'FAQ',
    embarquement: 'Boarding',
  },
  sectionNav: { label: 'Page sections' },
  scrollToTop: 'Back to top',
  intro: {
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
  },
  waitlist: {
    emailLabel: 'E-mail address',
    placeholder: 'you@email.com',
    submit: 'Notify me',
    loading: 'One moment…',
    invalidEmail: 'Hmm, that e-mail address doesn’t look right.',
    serverError: 'Oops, something went wrong. Try again in a moment.',
    joinedTitle: 'You’re on the list!',
    joinedBefore: 'We’ll let',
    joinedAfter: 'know as soon as the mobile app is out.',
  },
  manifesto: {
    label: 'Manifesto',
    text: 'Thirty open tabs, hours of comparing, and still no ticket. Seego turns the search into a game: you swipe what excites you, we map out the route.',
  },
  journey: {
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
  },
  features: {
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
  },
  phone: {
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
  },
  webapp: {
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
  },
  departures: {
    badge: 'Trending inspiration',
    title: 'Upcoming departures.',
    subtitle: 'The destinations the community is swiping right now.',
    columns: { flight: 'Flight', destination: 'Destination', time: 'Time', status: 'Status' },
    cities: {
      lisbon: 'LISBON',
      rome: 'ROME',
      barcelona: 'BARCELONA',
      reykjavik: 'REYKJAVIK',
      prague: 'PRAGUE',
    },
    countries: {
      lisbon: 'Portugal',
      rome: 'Italy',
      barcelona: 'Spain',
      reykjavik: 'Iceland',
      prague: 'Czechia',
    },
    statuses: {
      boarding: 'BOARDING',
      onTime: 'ON TIME',
      favourite: 'FAVOURITE',
      trending: 'TRENDING',
    },
  },
  survey: {
    label: 'Your say',
    title: ['Help us', 'map out the route.'],
    intro:
      'A few questions about how you plan your trips. Your answers decide what we build first in the app.',
    cta: 'Take the survey',
    duration: '3 minutes, anonymous',
    qrAlt: 'QR code to the Seego survey',
    tag: 'Cabin bag',
    shareMobile: 'Get your travel buddies to scan it.',
    shareDesktop: 'Rather use your phone? Scan it and answer on the go.',
  },
  takeoff: {
    alt: 'Airplane wing above a sea of clouds, seen from a window',
    left: 'Ready to',
    right: 'take off?',
  },
  faq: {
    title: 'Frequently asked questions',
    subtitle: 'Everything you need to know before launch.',
    items: [
      {
        question: 'When is the app coming out?',
        answer:
          'We’re aiming for a launch very soon on iOS and Android. Sign up with your e-mail to be the first to know on launch day.',
      },
      {
        question: 'How much does Seego cost?',
        answer:
          'The app will be free at launch: you’ll be able to discover destinations and build your itinerary without paying a thing.',
      },
      {
        question: 'How does swiping work?',
        answer:
          'Swipe right on the places and activities you like, left on the rest. From your favourites, Seego automatically puts together a day-by-day itinerary.',
      },
      {
        question: 'Which platforms will it be available on?',
        answer: 'Seego is coming to iOS and Android from day one.',
      },
      {
        question: 'What do you do with my e-mail?',
        answer:
          'We only use it to tell you about the launch and keep you posted on what’s new. No spam, and you can unsubscribe at any time.',
      },
    ],
  },
  boardingPass: {
    title: 'Boarding pass',
    airline: 'Seego Air',
    from: 'Paris',
    to: 'Your next swipe',
    fields: [
      { label: 'Passenger', value: 'You' },
      { label: 'Flight', value: 'SG 001' },
      { label: 'Gate', value: 'Mobile' },
      { label: 'Seat', value: '1A' },
    ],
    stampLabel: 'Departure',
    stampValue: 'Soon',
    heading: 'Spontaneous travel is landing on mobile.',
    body: 'Leave your e-mail and get notified as soon as downloads open.',
  },
  consent: {
    label: 'Audience measurement',
    title: 'We measure our audience, but only if you agree',
    body: 'Seego uses PostHog to understand how this page is used and to improve it. Nothing is recorded without your consent, and you can change your mind at any time.',
    refuse: 'Decline',
    accept: 'Accept',
  },
  footer: {
    madeWith: 'Made with ❤ for travellers.',
    legalNav: 'Legal information',
    legalNotice: 'Legal notice',
    privacy: 'Privacy',
    cookies: 'Manage cookies',
  },
  legal: {
    back: 'Back to home',
    lastUpdated: 'Last updated:',
  },
};
