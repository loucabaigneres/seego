import type { Messages } from '../../messages';

export const faq: Messages['faq'] = {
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
};
