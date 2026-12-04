import type { Messages } from '../../messages';

export const consent: Messages['consent'] = {
  label: 'Audience measurement',
  title: 'We measure our audience, but only if you agree',
  body: 'Seego uses PostHog to understand how this page is used and to improve it. Nothing is recorded without your consent, and you can change your mind at any time.',
  refuse: 'Decline',
  accept: 'Accept',
};
