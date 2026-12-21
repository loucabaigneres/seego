import { escapeHtml } from './blocks.js';

/**
 * "Le mot de <mascotte>": a short note signed by the mascot, under the title of a newsletter.
 *
 * The models on Resend have no slot for it: the API inserts one (`<!--seego:mascotte-->`) right
 * after the first card (the title) the first time an edition gets a note. The note itself is
 * kept in the slot (`<!--seego-words:<base64>-->`) so the editor can read it back. An empty note
 * empties the slot: nothing shows in the e-mail.
 */

export type Mascot = { name: string; imageUrl: string };

const OPEN = '<!--seego:mascotte-->';
const CLOSE = '<!--/seego:mascotte-->';
const SLOT = /<!--seego:mascotte-->([\s\S]*?)<!--\/seego:mascotte-->/;
const WORDS = /<!--seego-words:([A-Za-z0-9+/=]+)-->/;
// The gap row the models put between two cards; the slot goes after the first one.
const GAP = '<tr><td style="height:16px;line-height:16px;font-size:16px;">&nbsp;</td></tr>';

/** The note currently in the e-mail ('' if none). */
export function readMascotWords(html: string): string {
  const words = WORDS.exec(SLOT.exec(html)?.[1] ?? '');
  return words ? Buffer.from(words[1], 'base64').toString() : '';
}

/** The card rows (a card and its gap) showing the note. */
export function renderMascotNote(mascot: Mascot, words: string) {
  const encoded = Buffer.from(words).toString('base64');
  const text = escapeHtml(words.trim()).replace(/\r?\n/g, '<br />');
  return `<!--seego-words:${encoded}--><tr><td bgcolor="#F7F0E8" style="background-color:#F7F0E8;border-radius:20px;border-top:1px solid #EADBCB;border-bottom:1px solid #EADBCB;border-left:1px solid #EADBCB;border-right:1px solid #EADBCB;padding-top:22px;padding-bottom:22px;padding-left:24px;padding-right:24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="72" valign="top" style="width:72px;padding-right:16px;"><img src="${escapeHtml(mascot.imageUrl)}" width="72" height="72" alt="${escapeHtml(mascot.name)}" border="0" style="display:block;width:72px;height:72px;border-radius:36px;" /></td><td valign="top"><p style="margin-top:0;margin-bottom:6px;font-family:'Hanken Grotesk',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:2px;text-transform:uppercase;font-weight:bold;color:#5C1426;">Le mot de ${escapeHtml(mascot.name)}</p><p style="margin-top:0;margin-bottom:0;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:17px;line-height:25px;color:#22090F;">${text}</p></td></tr></table></td></tr>${GAP}`;
}

/** Puts `words` in the e-mail (inserting the slot if needed); empty words remove the note. */
export function applyMascotWords(html: string, mascot: Mascot, words: string): string {
  const content = words.trim() ? renderMascotNote(mascot, words) : '';
  if (SLOT.test(html)) {
    return html.replace(SLOT, () => OPEN + content + CLOSE);
  }
  if (!content) return html;
  const at = html.indexOf(GAP);
  if (at === -1) return html;
  const after = at + GAP.length;
  return html.slice(0, after) + OPEN + content + CLOSE + html.slice(after);
}
