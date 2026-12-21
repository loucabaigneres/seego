/**
 * Folders of the e-mail templates, encoded in their name so the Resend dashboard (which has
 * no folders) and the back-office show the same thing:
 * - `Modèle · Top 5 de la semaine`: a recurring newsletter, never sent itself. Each week the
 *   back-office copies it into an edition ("Préparer une édition").
 * - `À envoyer · Top 5 · semaine du 14/12`: an edition (or a one-off e-mail) to finish and send.
 * - `Envoyé · 18/12/2026 · Top 5 · semaine du 14/12`: renamed by the API when its broadcast goes out.
 * - anything else (`Seego - …`): e-mails sent automatically by the app (sign-up, password…).
 */

export type TemplateFolder = 'modele' | 'a-envoyer' | 'envoye' | 'automatique';

const SEP = ' · ';
const PREFIX = { modele: 'Modèle', 'a-envoyer': 'À envoyer', envoye: 'Envoyé' } as const;

export function folderOf(name: string): TemplateFolder {
  if (name.startsWith(PREFIX.modele + SEP)) return 'modele';
  if (name.startsWith(PREFIX['a-envoyer'] + SEP)) return 'a-envoyer';
  if (name.startsWith(PREFIX.envoye + SEP)) return 'envoye';
  return 'automatique';
}

/** The name without its folder prefix (and send date). */
export function titleOf(name: string): string {
  switch (folderOf(name)) {
    case 'modele':
      return name.slice(PREFIX.modele.length + SEP.length);
    case 'a-envoyer':
      return name.slice(PREFIX['a-envoyer'].length + SEP.length);
    case 'envoye':
      return name.split(SEP).slice(2).join(SEP) || name;
    default:
      return name;
  }
}

export const frDate = (date: Date) =>
  date.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });

/** Resend refuses template names longer than this. */
export const MAX_NAME_LENGTH = 50;

/** `prefix + title`, the title shortened with "…" so the whole name fits on Resend. */
const fit = (prefix: string, title: string) => {
  const room = MAX_NAME_LENGTH - prefix.length;
  return prefix + (title.length <= room ? title : `${title.slice(0, room - 1).trimEnd()}…`);
};

export const toSendName = (title: string) => fit(`${PREFIX['a-envoyer']}${SEP}`, title);

export const sentName = (name: string, sentAt: Date) =>
  fit(`${PREFIX.envoye}${SEP}${frDate(sentAt)}${SEP}`, titleOf(name));
