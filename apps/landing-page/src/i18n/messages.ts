import * as enApp from './messages/en/app';
import * as enConsent from './messages/en/consent';
import * as enContact from './messages/en/contact';
import * as enDepartures from './messages/en/departures';
import * as enFaq from './messages/en/faq';
import * as enIntro from './messages/en/intro';
import * as enJourney from './messages/en/journey';
import * as enLayout from './messages/en/layout';
import * as enSurvey from './messages/en/survey';
import * as enTakeoff from './messages/en/takeoff';
import * as enWaitlist from './messages/en/waitlist';
import * as enWebapp from './messages/en/webapp';
import * as frApp from './messages/fr/app';
import * as frConsent from './messages/fr/consent';
import * as frContact from './messages/fr/contact';
import * as frDepartures from './messages/fr/departures';
import * as frFaq from './messages/fr/faq';
import * as frIntro from './messages/fr/intro';
import * as frJourney from './messages/fr/journey';
import * as frLayout from './messages/fr/layout';
import * as frSurvey from './messages/fr/survey';
import * as frTakeoff from './messages/fr/takeoff';
import * as frWaitlist from './messages/fr/waitlist';
import * as frWebapp from './messages/fr/webapp';

/**
 * French copy, the reference: its shape is the `Messages` type every other language must fill.
 * Addresses the visitor with "tu". Legal pages are full documents per language (src/pages/legal).
 *
 * Each language is a folder (`messages/fr`, `messages/en`) with one file per theme; every export
 * of a theme file becomes a top-level key (`t.faq`, `t.journey`…).
 */
export const fr = {
  ...frLayout,
  ...frConsent,
  ...frIntro,
  ...frJourney,
  ...frApp,
  ...frWebapp,
  ...frDepartures,
  ...frSurvey,
  ...frTakeoff,
  ...frFaq,
  ...frWaitlist,
  ...frContact,
};

export type Messages = typeof fr;

/** English copy. Typed against the French reference, so a missing key fails the typecheck. */
export const en: Messages = {
  ...enLayout,
  ...enConsent,
  ...enIntro,
  ...enJourney,
  ...enApp,
  ...enWebapp,
  ...enDepartures,
  ...enSurvey,
  ...enTakeoff,
  ...enFaq,
  ...enWaitlist,
  ...enContact,
};
