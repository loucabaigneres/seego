/**
 * Publisher details shown on the legal pages (mentions légales / politique de confidentialité).
 * Values wrapped in [brackets] still have to be filled in before going live.
 * `lastUpdated` is an ISO date, formatted in the visitor's language by LegalLayout.
 * Keep in sync with apps/web/src/features/legal/lib/legal.ts (same publisher).
 */
export const LEGAL = {
  siteName: 'Seego',
  siteUrl: 'https://www.seego.fr',
  appUrl: 'https://app.seego.fr',
  publisher: '[Raison sociale ou nom du responsable]',
  legalForm: '[Forme juridique et capital social, ou « Projet étudiant »]',
  address: '[Adresse postale du siège]',
  registration: '[RCS / SIREN, ou « Non immatriculé »]',
  publicationDirector: '[Nom du directeur de la publication]',
  contactEmail: 'contact@seego.fr',
  lastUpdated: '2026-12-01',
} as const;

export const ROUTES = {
  home: '/',
  privacy: '/confidentialite',
  legalNotice: '/mentions-legales',
} as const;
