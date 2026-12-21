import { escapeHtml } from './blocks.js';

/**
 * The parts of a newsletter the team writes by hand, filled from the back-office.
 *
 * A template leaves each of them as `[À compléter : <hint>]`. The back-office lists them as form
 * fields (`parseFields`) and writes the answers back (`applyFields`). A filled field is kept
 * between `<!--seego-field:<meta>-->…<!--/seego-field-->`, `meta` holding the hint and the raw
 * value (base64 JSON), so it can be edited again. Placeholders inside data blocks
 * (`<!--seego:top5-->`…) are not fields: the data fills them.
 *
 * Kinds, read from where the placeholder sits:
 * - `text`: anywhere in the text; line breaks become `<br />`;
 * - `image`: a whole paragraph whose hint starts with "image": replaced by the picture;
 * - `url`: a whole `href="…"`: the link of a button, kept editable through a
 *   `data-seego-url` attribute once set;
 * - a whole paragraph whose hint says "supprimer" is optional: left empty, it disappears.
 */

export type FieldKind = 'text' | 'image' | 'url';

export type EditableField = {
  index: number;
  hint: string;
  kind: FieldKind;
  optional: boolean;
  /** The heading or label above the field in the e-mail, to show where it goes. */
  section: string | null;
  /** Current value; null while it is still to write. */
  value: string | null;
};

type FieldMeta = { h: string; k: FieldKind; o: boolean; v: string; p?: string };

const TODO = String.raw`\[À compléter : ([^\]]*)\]`;
const B64 = '([A-Za-z0-9+/=]+)';
// Order matters: filled fields first, then placeholders in a link, a whole paragraph, anywhere.
// Groups: 1 filled meta, 2 filled-link meta, 3 link hint, 4 paragraph tag, 5 paragraph hint,
// 6 hint.
const TOKEN = new RegExp(
  [
    String.raw`<!--seego-field:${B64}-->[\s\S]*?<!--/seego-field-->`,
    String.raw`href="[^"]*" data-seego-url="${B64}"`,
    String.raw`href="${TODO}"`,
    String.raw`(<p\b[^>]*>)${TODO}</p>`,
    TODO,
  ].join('|'),
  'g',
);
const BLOCK = /<!--seego:([a-z0-9-]+)-->[\s\S]*?<!--\/seego:\1-->/g;
const SECTION = /<p\b[^>]*(?:text-transform:uppercase|font-family:Georgia)[^>]*>([\s\S]*?)<\/p>/g;

const encodeMeta = (meta: FieldMeta) => Buffer.from(JSON.stringify(meta)).toString('base64');
const decodeMeta = (raw: string) => JSON.parse(Buffer.from(raw, 'base64').toString()) as FieldMeta;

const stripTags = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCharCode(Number(code)))
    .trim();

/** Ranges of the data blocks, whose placeholders are not fields. */
function blockRanges(html: string) {
  return [...html.matchAll(BLOCK)].map((m) => [m.index, m.index + m[0].length] as const);
}

/** Last heading or eyebrow before `offset`, without placeholders. */
function sectionBefore(html: string, offset: number): string | null {
  let section: string | null = null;
  for (const m of html.slice(0, offset).matchAll(SECTION)) {
    const label = stripTags(m[1]);
    if (label && !label.includes('[À compléter')) section = label;
  }
  return section;
}

type Token = { start: number; end: number; field: EditableField; meta?: FieldMeta; pOpen?: string };

function tokens(html: string): Token[] {
  const blocks = blockRanges(html);
  const result: Token[] = [];
  for (const m of html.matchAll(TOKEN)) {
    const start = m.index;
    if (blocks.some(([from, to]) => start >= from && start < to)) continue;
    const end = start + m[0].length;
    const index = result.length;
    const section = sectionBefore(html, start);

    if (m[1] || m[2]) {
      const meta = decodeMeta(m[1] ?? m[2]);
      result.push({
        start,
        end,
        meta,
        pOpen: meta.p,
        field: { index, hint: meta.h, kind: meta.k, optional: meta.o, section, value: meta.v },
      });
      continue;
    }
    const pOpen = m[4];
    const hint = (m[3] ?? m[5] ?? m[6]).trim();
    const kind: FieldKind =
      m[3] !== undefined ? 'url' : pOpen && /^image\b/i.test(hint) ? 'image' : 'text';
    const optional = Boolean(pOpen) && /supprimer/i.test(hint);
    result.push({
      start,
      end,
      pOpen,
      field: { index, hint, kind, optional, section, value: null },
    });
  }
  return result;
}

export function parseFields(html: string): EditableField[] {
  return tokens(html).map((t) => t.field);
}

const textHtml = (value: string) => escapeHtml(value.trim()).replace(/\r?\n/g, '<br />');

const imageHtml = (url: string) =>
  `<img src="${escapeHtml(url)}" width="496" alt="Seego" border="0" style="display:block;width:100%;max-width:496px;height:auto;border-radius:14px;" />`;

export class FieldError extends Error {}

/**
 * Writes `values` (by field index) into the template. Fields left out keep their state.
 * `hints` guards against a template changed since the form was loaded.
 */
export function applyFields(
  html: string,
  values: { index: number; hint: string; value: string }[],
): string {
  const all = tokens(html);
  const byIndex = new Map(values.map((v) => [v.index, v]));
  let out = '';
  let cursor = 0;
  for (const token of all) {
    const input = byIndex.get(token.field.index);
    out += html.slice(cursor, token.start);
    cursor = token.end;
    if (!input) {
      out += html.slice(token.start, token.end);
      continue;
    }
    if (input.hint !== token.field.hint) {
      throw new FieldError('Le mail a changé entre-temps : recharge la page.');
    }
    const { kind, optional } = token.field;
    const value = input.value.trim();
    if (kind === 'url' || kind === 'image') {
      if (value && !/^https:\/\/\S+$/.test(value)) {
        throw new FieldError(
          `« ${token.field.hint} » : il faut une adresse qui commence par https://`,
        );
      }
    }
    if (!value && !optional) {
      // Still to write: put the placeholder back.
      const placeholder = `[À compléter : ${token.field.hint}]`;
      out +=
        kind === 'url'
          ? `href="${placeholder}"`
          : token.pOpen
            ? `${token.pOpen}${placeholder}</p>`
            : placeholder;
      continue;
    }
    const meta: FieldMeta = { h: token.field.hint, k: kind, o: optional, v: value };
    if (kind === 'url') {
      out += `href="${escapeHtml(value)}" data-seego-url="${encodeMeta(meta)}"`;
      continue;
    }
    if (token.pOpen) meta.p = token.pOpen;
    const body =
      kind === 'image'
        ? imageHtml(value)
        : !value
          ? ''
          : token.pOpen
            ? `${token.pOpen}${textHtml(value)}</p>`
            : textHtml(value);
    out += `<!--seego-field:${encodeMeta(meta)}-->${body}<!--/seego-field-->`;
  }
  return out + html.slice(cursor);
}

/** Sample contact values shown in the back-office preview instead of the Resend placeholders. */
export function withSampleContact(html: string) {
  return html
    .replaceAll(
      '{{{contact.referral_summary}}}',
      'Tu es 3e du classement avec 2 amis inscrits grâce à toi.',
    )
    .replaceAll('{{{contact.referral_url}}}', 'https://app.seego.fr/?ref=exemple')
    .replaceAll('{{{contact.vote_token}}}', 'apercu')
    .replaceAll('{{{contact.unsubscribe_url}}}', '#');
}
