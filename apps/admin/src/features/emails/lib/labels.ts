import type { RouterOutputs } from '@/lib/trpc';

type EmailOutputs = RouterOutputs['admin']['email'];
export type EmailTemplate = EmailOutputs['templates']['templates'][number];
export type Broadcast = EmailOutputs['broadcasts']['broadcasts'][number];
export type ContactImport = NonNullable<EmailOutputs['overview']['lastImport']>;

type BadgeVariant = 'default' | 'secondary' | 'outline' | 'success' | 'destructive';

/** Word typed by hand to confirm a broadcast (checked again by the API). */
export const BROADCAST_CONFIRMATION_WORD = 'ENVOYER';

export const resendTemplateUrl = (id: string) => `https://resend.com/templates/${id}`;
export const resendBroadcastUrl = (id: string) => `https://resend.com/broadcasts/${id}`;

export const TEMPLATE_STATUS: Record<
  EmailTemplate['status'],
  { label: string; variant: BadgeVariant }
> = {
  draft: { label: 'Brouillon', variant: 'secondary' },
  published: { label: 'Publié', variant: 'success' },
};

export const BROADCAST_STATUS: Record<
  Broadcast['status'],
  { label: string; variant: BadgeVariant }
> = {
  draft: { label: 'Brouillon', variant: 'secondary' },
  queued: { label: 'En cours d’envoi', variant: 'outline' },
  sent: { label: 'Envoyée', variant: 'success' },
};

export const IMPORT_STATUS: Record<
  ContactImport['status'],
  { label: string; variant: BadgeVariant }
> = {
  queued: { label: 'En attente', variant: 'outline' },
  in_progress: { label: 'En cours', variant: 'outline' },
  completed: { label: 'Terminé', variant: 'success' },
  failed: { label: 'Échec', variant: 'destructive' },
};

export const isImportRunning = (status: ContactImport['status'] | undefined) =>
  status === 'queued' || status === 'in_progress';

export const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;

type NewsletterOutputs = RouterOutputs['admin']['newsletter'];
export type NewsletterPoll = NewsletterOutputs['polls'][number];
export type WeekData = NewsletterOutputs['weekData'];

export type TemplateFolder = EmailTemplate['folder'];

/** Template folders, in display order (the folder is encoded in the template name). */
export const TEMPLATE_FOLDERS: { folder: TemplateFolder; label: string; description: string }[] = [
  {
    folder: 'a-envoyer',
    label: 'À envoyer',
    description:
      'Brouillons et mails ponctuels : « Modifier » ouvre l’éditeur, « Créer une campagne » quand l’état est « Prêt ».',
  },
  {
    folder: 'modele',
    label: 'Modèles récurrents',
    description:
      'Jamais envoyés tels quels : « Préparer une édition » en fait une copie dans « À envoyer ».',
  },
  {
    folder: 'envoye',
    label: 'Envoyés',
    description: 'Rangés ici automatiquement quand leur campagne part, avec la date d’envoi.',
  },
  {
    folder: 'automatique',
    label: 'Emails automatiques',
    description:
      'Envoyés par l’app (inscription, mot de passe, créateurs) : ne pas en faire de campagne.',
  },
];

/** What each data block of a template contains. */
export const BLOCK_LABELS: Record<EmailTemplate['blocks'][number], string> = {
  top5: 'Top 5 des lieux likés',
  chiffre: 'Chiffre de la semaine',
  sondage: 'Sondage',
  'resultat-sondage': 'Résultat d’un sondage',
  wrapped: 'Wrapped de l’année',
};

export type Edition = NewsletterOutputs['edition'];
export type EditionField = Edition['fields'][number];

/** `short` names the drafts ("Coulisses · 18/12"): Resend caps names at 50 characters. */
type ModelInfo = { name: string; short: string; description: string };

/** Plain names of the recurring models, by their title on Resend, in the weekly rotation order. */
export const MODELS: Record<string, ModelInfo> = {
  'Top 5 & destination de la semaine': {
    name: 'Le Top 5 de la semaine',
    short: 'Top 5',
    description: 'Les 5 lieux les plus likés (automatique) et une destination coup de cœur.',
  },
  'Itinéraire 48 h, duel & chiffre': {
    name: 'Le week-end clé en main',
    short: 'Week-end 48 h',
    description: 'Un programme de 48 h dans une ville, un duel à voter et un chiffre étonnant.',
  },
  'Coulisses & C’est toi qui décides': {
    name: 'Les coulisses',
    short: 'Coulisses',
    description: 'Ce que l’équipe a construit cette semaine, et une question à faire voter.',
  },
  'Insta → Seego': {
    name: 'L’astuce Insta',
    short: 'Astuce Insta',
    description: 'Comment ajouter un reel à son voyage, le résultat du dernier vote et le Top 5.',
  },
  'Wrapped de l’année': {
    name: 'Le récap de l’année',
    short: 'Récap de l’année',
    description: 'Les chiffres, les villes et les lieux préférés de l’année (automatique).',
  },
};

/** The model a model or an edition comes from ("Coulisses · 18/12", older "Coulisses & … · 18/12"). */
export function modelOf(title: string): string | undefined {
  return Object.keys(MODELS).find(
    (t) => title === t || title.startsWith(`${t} · `) || title.startsWith(`${MODELS[t].short} · `),
  );
}

/** Plain name of a model or of an edition made from it. */
export function friendlyName(title: string) {
  const model = modelOf(title);
  return model ? MODELS[model].name : title;
}

/** What to ask for each "[À compléter : …]" of the models, with an example answer. */
export const FIELD_GUIDE: Record<string, { label: string; example: string }> = {
  '2-3 phrases d’intro : l’actu de la semaine, le ton complice': {
    label: 'Ton petit mot d’intro',
    example:
      'Cette semaine, vous avez été nombreux à rêver de soleil : le Portugal a explosé les compteurs de likes. Voici vos coups de cœur.',
  },
  'ville, pays': { label: 'La destination de la semaine', example: 'Porto, Portugal' },
  'lieu 1, lieu 2, lieu 3 en une ligne chacun': {
    label: 'Les 3 lieux incontournables',
    example: 'La librairie Lello\nLa tour des Clérigos\nLe pont Dom-Luís au coucher du soleil',
  },
  '3 adresses moins connues': {
    label: 'Les 3 pépites moins connues',
    example: 'Le jardin du Palais de Cristal\nLe café Majestic\nLa plage de Foz',
  },
  'un piège à touristes ou un mauvais timing': {
    label: 'L’erreur à éviter',
    example:
      'Faire la queue 1 h devant la librairie Lello : réserve ton billet en ligne la veille.',
  },
  ville: { label: 'La ville du week-end', example: 'Lisbonne' },
  'pourquoi cette ville ce week-end, en 2 phrases': {
    label: 'Pourquoi cette ville ?',
    example:
      'Du soleil même en hiver, des pastéis de nata à chaque coin de rue et des vols à moins de 2 h 30 : parfait pour un week-end.',
  },
  'matin, midi, après-midi, soir : 1 ligne par moment': {
    label: 'Le programme du samedi',
    example:
      'Matin : balade dans l’Alfama\nMidi : déjeuner au Time Out Market\nAprès-midi : tram 28 et Chiado\nSoir : coucher de soleil à Senhora do Monte',
  },
  'matin, midi, après-midi : 1 ligne par moment': {
    label: 'Le programme du dimanche',
    example:
      'Matin : pastéis de nata à Belém\nMidi : sardines au bord du Tage\nAprès-midi : LX Factory',
  },
  'une phrase d’accroche sur ce qu’on a construit ou appris': {
    label: 'La phrase d’accroche',
    example: 'Cette semaine, on a enfin rendu Seego utilisable à plusieurs.',
  },
  'la nouveauté ou l’amélioration, ce qu’elle change pour toi': {
    label: 'Ce qu’on a construit',
    example:
      'Tu peux maintenant inviter tes amis dans un voyage avec un simple code : chacun ajoute ses envies et vous votez ensemble.',
  },
  'un bug ou un choix difficile, raconté honnêtement': {
    label: 'La galère de la semaine',
    example: 'Les itinéraires oubliaient parfois le déjeuner. C’est corrigé, promis.',
  },
  'ce qui arrive dans les prochaines semaines': {
    label: 'Ce qui arrive bientôt',
    example: 'L’application mobile arrive en janvier.',
  },
  'un reel qui a cartonné, et les lieux que Seego y a trouvés': {
    label: 'L’exemple de la semaine',
    example:
      'Un reel « 10 spots secrets à Rome » : Seego y a trouvé 8 lieux, dont le Giardino degli Aranci et le quartier Coppedè.',
  },
  '2 phrases : merci, ce que l’année a représenté pour Seego': {
    label: 'Ton mot de fin d’année',
    example:
      'Merci d’avoir été là dès le début. Cette année, Seego est passé d’une idée à une app que vous utilisez pour de vrai.',
  },
  'ce qui arrive en début d’année : app mobile, nouvelles villes…': {
    label: 'Ce qui arrive l’an prochain',
    example:
      'L’app mobile, 20 nouvelles villes et des voyages encore plus faciles à organiser à plusieurs.',
  },
  'nom de la mascotte': { label: 'Le nom de la mascotte', example: 'Gaspard' },
  'image de la mascotte': {
    label: 'L’image de la mascotte',
    example: 'https://www.seego.fr/mascotte.png',
  },
  'sa personnalité en 2-3 phrases, d’où vient son nom': {
    label: 'Sa personnalité',
    example: 'Curieux et jamais à l’heure à l’aéroport, notre mascotte a déjà fait 40 pays.',
  },
  'une destination et pourquoi': {
    label: 'Son voyage préféré',
    example: 'Lisbonne, pour les couchers de soleil depuis les belvédères.',
  },
  'lien du compte Instagram de Seego': {
    label: 'Le lien du compte Instagram',
    example: 'https://www.instagram.com/seego',
  },
  'ce que gagnent les premiers du classement, ou supprimer ce paragraphe': {
    label: 'Ce que gagnent les premiers',
    example: 'Les 3 premiers gagnent un accès anticipé à l’app mobile.',
  },
};

/** Sub-sections of the Emails page, in tab order (`?onglet=` in the URL). */
export const EMAIL_TABS = [
  { value: 'templates', label: 'Templates' },
  { value: 'campagnes', label: 'Campagnes' },
  { value: 'audience', label: 'Audience' },
  { value: 'sondages', label: 'Sondages' },
  { value: 'donnees', label: 'Données & classement' },
] as const;

export type EmailTab = (typeof EMAIL_TABS)[number]['value'];

export const isEmailTab = (value: unknown): value is EmailTab =>
  EMAIL_TABS.some((tab) => tab.value === value);
