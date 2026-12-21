/**
 * Data blocks injected into newsletter templates.
 *
 * A template marks each automatic block with a pair of HTML comments:
 * `<!--seego:top5-->…<!--/seego:top5-->`. Saving an edition in the back-office replaces what
 * sits between them, markers kept, so it can be refilled as often as needed. Everything
 * else in the template is text the team writes by hand; the parts still to write carry
 * `[À compléter`, which blocks the broadcast until they are gone.
 *
 * The markup follows the existing Seego e-mails: table layout, inline styles, charte colours.
 */

export const BLOCK_KEYS = ['top5', 'chiffre', 'sondage', 'resultat-sondage', 'wrapped'] as const;
export type BlockKey = (typeof BLOCK_KEYS)[number];

/** Text left in a template for the team to write; a broadcast is refused while it remains. */
export const TODO_MARK = '[À compléter';

const C = {
  vino: '#5C1426',
  cream: '#F7F0E8',
  sand: '#EADBCB',
  peach: '#F5C6A8',
  cta: '#F08A5D',
  ink: '#22090F',
  body: '#3A2227',
  muted: '#6A5055',
};
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "'Hanken Grotesk',Arial,Helvetica,sans-serif";

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const text = (content: string, size: number, color: string, extra = '') =>
  `<p style="margin-top:0;margin-bottom:0;font-family:${SANS};font-size:${size}px;line-height:${Math.round(size * 1.45)}px;color:${color};${extra}">${content}</p>`;

const title = (content: string, size = 24) =>
  `<p style="margin-top:0;margin-bottom:16px;font-family:${SERIF};font-size:${size}px;line-height:${size + 6}px;color:${C.ink};">${content}</p>`;

const table = (rows: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>`;

const spacer = (height: number) =>
  `<tr><td style="height:${height}px;line-height:${height}px;font-size:${height}px;">&nbsp;</td></tr>`;

/** Replaces the content of every marked block given in `blocks`; returns the keys not found. */
export function fillBlocks(html: string, blocks: Partial<Record<BlockKey, string>>) {
  let result = html;
  const missing: BlockKey[] = [];
  for (const [key, content] of Object.entries(blocks) as [BlockKey, string][]) {
    const pattern = new RegExp(`(<!--seego:${key}-->)[\\s\\S]*?(<!--/seego:${key}-->)`, 'g');
    if (!pattern.test(result)) {
      missing.push(key);
      continue;
    }
    // A function, so `$` in the content is never read as a replacement pattern.
    result = result.replace(pattern, (_m, open: string, close: string) => open + content + close);
  }
  return { html: result, missing };
}

/** Block keys a template marks, in order of appearance. */
export function blocksIn(html: string): BlockKey[] {
  return BLOCK_KEYS.filter((key) => html.includes(`<!--seego:${key}-->`));
}

export type RankedPlace = {
  name: string;
  city: string | null;
  country: string | null;
  likes: number;
  photo: string | null;
  description: string | null;
};

const placeLine = (place: RankedPlace, rank: number) => {
  const where = [place.city, place.country].filter(Boolean).join(', ');
  const photo = place.photo?.startsWith('https://')
    ? `<td width="88" valign="top" style="width:88px;padding-right:16px;"><img src="${escapeHtml(place.photo)}" width="88" height="88" alt="${escapeHtml(place.name)}" border="0" style="display:block;width:88px;height:88px;border-radius:14px;object-fit:cover;" /></td>`
    : '';
  const likes = `${place.likes} like${place.likes > 1 ? 's' : ''}`;
  return `<tr><td>${table(`<tr>${photo}<td valign="top">
${text(`<span style="font-family:${SERIF};font-size:22px;color:${C.cta};">${rank}</span>&nbsp; <b style="color:${C.ink};font-size:17px;">${escapeHtml(place.name)}</b>`, 15, C.body)}
${where ? text(escapeHtml(where), 13, C.muted, 'margin-top:2px;') : ''}
${place.description ? text(escapeHtml(place.description), 14, C.body, 'margin-top:6px;') : ''}
${text(likes, 12, C.vino, 'margin-top:6px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;')}
</td></tr>`)}</td></tr>`;
};

/** Ranked list of places (Top 5 of the week, Wrapped). */
export function renderPlaces(places: RankedPlace[]) {
  if (places.length === 0) {
    return text(
      'Pas encore assez de likes cette semaine : reviens la semaine prochaine !',
      15,
      C.body,
    );
  }
  return table(places.map((place, i) => placeLine(place, i + 1)).join(spacer(18)));
}

/** "Le chiffre de la semaine": a big number and what it means. */
export function renderFigure(value: string, label: string) {
  return `<p style="margin-top:0;margin-bottom:8px;font-family:${SERIF};font-size:56px;line-height:60px;color:${C.vino};">${escapeHtml(value)}</p>${text(escapeHtml(label), 16, C.body)}`;
}

export type PollForEmail = {
  id: string;
  question: string;
  options: { key: string; label: string }[];
};

/**
 * One button per answer. The link carries the subscriber's signed token (Resend contact property
 * `vote_token`, filled in each broadcast), so the API knows who voted without a login.
 */
export function renderPoll(poll: PollForEmail, apiUrl: string) {
  const base = apiUrl.replace(/\/$/, '');
  const buttons = poll.options
    .map(
      (option) =>
        `<tr><td align="center" bgcolor="${C.vino}" style="background-color:${C.vino};border-radius:28px;"><a href="${base}/vote/${poll.id}/${encodeURIComponent(option.key)}?t={{{contact.vote_token}}}" style="display:block;padding-top:14px;padding-bottom:14px;padding-left:20px;padding-right:20px;font-family:${SANS};font-size:16px;line-height:20px;font-weight:bold;color:${C.cream};text-decoration:none;">${escapeHtml(option.label)}</a></td></tr>`,
    )
    .join(spacer(10));
  return `${title(escapeHtml(poll.question), 22)}${table(buttons)}${text('Un clic pour voter, tu peux changer d’avis jusqu’à la fermeture du vote.', 13, C.muted, 'margin-top:12px;')}`;
}

/** Results of a past poll, as horizontal bars. */
export function renderPollResults(poll: PollForEmail, counts: Record<string, number>) {
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const rows = poll.options
    .map((option) => {
      const n = counts[option.key] ?? 0;
      const pct = total === 0 ? 0 : Math.round((n / total) * 100);
      const bar =
        pct > 0
          ? `<td width="${pct}%" bgcolor="${C.cta}" style="background-color:${C.cta};height:10px;line-height:10px;font-size:10px;border-radius:5px;">&nbsp;</td>`
          : '';
      const rest =
        pct < 100
          ? `<td bgcolor="${C.cream}" style="background-color:${C.cream};height:10px;line-height:10px;font-size:10px;">&nbsp;</td>`
          : '';
      return `<tr><td>${text(`<b style="color:${C.ink};">${escapeHtml(option.label)}</b> · ${pct} %`, 15, C.body, 'margin-bottom:6px;')}${table(`<tr>${bar}${rest}</tr>`)}</td></tr>`;
    })
    .join(spacer(12));
  const voters = `${total} vote${total > 1 ? 's' : ''}`;
  return `${title(escapeHtml(poll.question), 22)}${table(rows)}${text(voters, 13, C.muted, 'margin-top:12px;')}`;
}

export type WrappedData = {
  year: number;
  likes: number;
  swipes: number;
  travelers: number;
  places: RankedPlace[];
  cities: { name: string; country: string; likes: number }[];
};

/** The yearly recap: key figures, most liked cities, most liked places. */
export function renderWrapped(data: WrappedData) {
  const figure = (value: number, label: string) =>
    `<td width="33%" align="center" valign="top" style="padding-left:4px;padding-right:4px;"><p style="margin-top:0;margin-bottom:4px;font-family:${SERIF};font-size:34px;line-height:38px;color:${C.vino};">${value.toLocaleString('fr-FR')}</p>${text(label, 13, C.body)}</td>`;
  const figures = table(
    `<tr>${figure(data.swipes, 'swipes')}${figure(data.likes, 'coups de cœur')}${figure(data.travelers, 'voyageurs')}</tr>`,
  );
  const cities =
    data.cities.length === 0
      ? ''
      : `${title('Les villes qui vous ont fait rêver', 22)}${table(
          data.cities
            .map(
              (city, i) =>
                `<tr><td>${text(`<span style="font-family:${SERIF};font-size:20px;color:${C.cta};">${i + 1}</span>&nbsp; <b style="color:${C.ink};">${escapeHtml(city.name)}</b>, ${escapeHtml(city.country)} · ${city.likes} likes`, 15, C.body)}</td></tr>`,
            )
            .join(spacer(8)),
        )}`;
  const gap = table(spacer(28));
  const places = `${title(`Vos lieux préférés de ${data.year}`, 22)}${renderPlaces(data.places)}`;
  return [figures, cities, places].filter(Boolean).join(gap);
}

/** Each data block of the template, and whether it already holds data (no placeholder left). */
export function blockStates(html: string) {
  return blocksIn(html).map((key) => {
    const match = new RegExp(`<!--seego:${key}-->([\\s\\S]*?)<!--/seego:${key}-->`).exec(html);
    return { key, filled: Boolean(match && !match[1].includes(TODO_MARK)) };
  });
}
