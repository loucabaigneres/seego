const HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#39': "'",
  nbsp: ' ',
};

const decodeHtmlEntities = (value: string): string =>
  value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(
      /&([a-z0-9#]+);/gi,
      (entity, name: string) => HTML_ENTITIES[name.toLowerCase()] ?? entity,
    );

/** Une balise `<meta>` entière, même si une valeur entre guillemets contient `>`. */
const META_TAG = /<meta\b(?:"[^"]*"|'[^']*'|[^"'>])*>/gi;

/**
 * Contenu de la balise `<meta>` d'une propriété, quel que soit l'ordre des attributs. La valeur
 * s'arrête au guillemet qui l'a ouverte : l'apostrophe de `content="J'ai testé"` en fait partie.
 */
const extractMeta = (html: string, property: string): string | null => {
  const isProperty = new RegExp(`\\sproperty=["']${property}["']`, 'i');
  const tag = html.match(META_TAG)?.find((meta) => isProperty.test(meta));
  const content = tag?.match(/\scontent=(["'])([\s\S]*?)\1/i)?.[2];

  return content ? decodeHtmlEntities(content).trim() || null : null;
};

export const extractOpenGraphDescription = (html: string): string | null =>
  extractMeta(html, 'og:description');

export const extractOpenGraphImage = (html: string): string | null => extractMeta(html, 'og:image');
