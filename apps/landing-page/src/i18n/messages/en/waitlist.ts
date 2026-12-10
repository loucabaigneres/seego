import type { Messages } from '../../messages';

export const waitlist: Messages['waitlist'] = {
  emailLabel: 'E-mail address',
  placeholder: 'you@email.com',
  submit: 'Notify me',
  loading: 'One moment…',
  invalidEmail: 'Hmm, that e-mail address doesn’t look right.',
  serverError: 'Oops, something went wrong. Try again in a moment.',
  joinedTitle: 'You’re on the list!',
  joinedBefore: 'We’ll let',
  joinedAfter: 'know as soon as the mobile app is out.',
  consentBefore:
    'By signing up, you agree to receive an e-mail from Seego when the app launches. You can unsubscribe at any time. More in our ',
  consentLink: 'privacy policy',
  consentAfter: '.',
};

export const boardingPass: Messages['boardingPass'] = {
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
};
