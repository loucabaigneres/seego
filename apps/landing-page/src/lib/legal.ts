/**
 * Publisher details shown on the legal pages (mentions légales / politique de confidentialité).
 * Seego is published by an individual entrepreneur (micro-entreprise) who holds the affiliate
 * account receiving the app's partner-link commissions: as a professional publisher, the full
 * identity, address and phone number are required (LCEN art. 6).
 * Texts that differ by language are given as { fr, en }.
 * `lastUpdated` is an ISO date, formatted in the visitor's language by LegalLayout.
 * Keep in sync with apps/web/src/config/legal.ts (same publisher).
 */
export const LEGAL = {
  siteName: 'Seego',
  siteUrl: 'https://www.seego.fr',
  appUrl: 'https://app.seego.fr',
  publisher: {
    fr: 'Noah Sfez',
    en: 'Noah Sfez',
  },
  legalForm: {
    fr: 'Entrepreneur individuel (micro-entreprise)',
    en: 'Sole proprietor (French micro-entreprise)',
  },
  address: '96 rue Charles Laffitte, 92200 Neuilly-sur-Seine, France',
  phone: '06 99 51 05 91',
  registration: {
    fr: 'SIREN 993 417 898',
    en: 'SIREN 993 417 898',
  },
  publicationDirector: {
    fr: 'Noah Sfez, joignable à contact@seego.fr',
    en: 'Noah Sfez, reachable at contact@seego.fr',
  },
  contactEmail: 'contact@seego.fr',
  lastUpdated: '2026-12-18',
} as const;

export const ROUTES = {
  home: '/',
  privacy: '/confidentialite',
  legalNotice: '/mentions-legales',
  /** The CGU only concern the web app (accounts): they live on app.seego.fr. */
  terms: 'https://app.seego.fr/cgu',
} as const;
