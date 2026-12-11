/**
 * Publisher details shown on the legal pages (mentions légales, confidentialité, CGU).
 * Seego is a student project of IIM Digital School, not a registered company: as a
 * non-professional publisher it may give the school's address (LCEN art. 6).
 * Keep in sync with apps/landing-page/src/lib/legal.ts (same publisher).
 */
export const LEGAL = {
  siteName: 'Seego',
  appHost: 'app.seego.fr',
  publisher: 'L’équipe Seego, projet étudiant de l’IIM Digital School',
  legalForm: 'Projet étudiant sans personnalité juridique, non commercial',
  address: 'Pôle Léonard de Vinci, 12 avenue Léonard de Vinci, 92400 Courbevoie, France',
  registration: 'Non immatriculé (pas de numéro SIREN)',
  publicationDirector: 'L’équipe Seego, joignable à contact@seego.fr',
  contactEmail: 'contact@seego.fr',
  lastUpdated: '11 décembre 2026',
  /** Version of the CGU, shown on the page and next to the sign-up checkbox. */
  termsVersion: '11 décembre 2026',
} as const;
