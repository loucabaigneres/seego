/**
 * Publisher details shown on the legal pages (mentions légales / politique de confidentialité).
 * Seego is a student project of IIM Digital School, not a registered company: as a
 * non-professional publisher it may give the school's address (LCEN art. 6).
 * Texts that differ by language are given as { fr, en }.
 * `lastUpdated` is an ISO date, formatted in the visitor's language by LegalLayout.
 * Keep in sync with apps/web/src/config/legal.ts (same publisher).
 */
export const LEGAL = {
  siteName: 'Seego',
  siteUrl: 'https://www.seego.fr',
  appUrl: 'https://app.seego.fr',
  publisher: {
    fr: 'L’équipe Seego, projet étudiant de l’IIM Digital School',
    en: 'The Seego team, a student project at IIM Digital School',
  },
  legalForm: {
    fr: 'Projet étudiant sans personnalité juridique, non commercial',
    en: 'Non-commercial student project without legal personality',
  },
  address: 'Pôle Léonard de Vinci, 12 avenue Léonard de Vinci, 92400 Courbevoie, France',
  registration: {
    fr: 'Non immatriculé (pas de numéro SIREN)',
    en: 'Not registered (no SIREN number)',
  },
  publicationDirector: {
    fr: 'L’équipe Seego, joignable à contact@seego.fr',
    en: 'The Seego team, reachable at contact@seego.fr',
  },
  contactEmail: 'contact@seego.fr',
  lastUpdated: '2026-12-07',
} as const;

export const ROUTES = {
  home: '/',
  privacy: '/confidentialite',
  legalNotice: '/mentions-legales',
  /** The CGU only concern the web app (accounts): they live on app.seego.fr. */
  terms: 'https://app.seego.fr/cgu',
} as const;
