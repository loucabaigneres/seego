/**
 * Publisher details shown on the legal pages (mentions légales, confidentialité, CGU).
 * Seego is published by an individual entrepreneur (micro-entreprise) who holds the affiliate
 * account (CJ / Booking) receiving the partner-link commissions: as a professional publisher,
 * the full identity, address and phone number are required (LCEN art. 6).
 * Keep in sync with apps/landing-page/src/lib/legal.ts (same publisher).
 */
export const LEGAL = {
  siteName: 'Seego',
  appHost: 'app.seego.fr',
  publisher: 'Noah Sfez',
  legalForm: 'Entrepreneur individuel (micro-entreprise)',
  address: '96 rue Charles Laffitte, 92200 Neuilly-sur-Seine, France',
  phone: '06 99 51 05 91',
  registration: 'SIREN 993 417 898',
  publicationDirector: 'Noah Sfez, joignable à contact@seego.fr',
  contactEmail: 'contact@seego.fr',
  lastUpdated: '18 décembre 2026',
  /** Version of the CGU, shown on the page and next to the sign-up checkbox. */
  termsVersion: '18 décembre 2026',
} as const;
