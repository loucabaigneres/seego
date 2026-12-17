import { describe, expect, it } from 'vitest';
import { applyFields, FieldError, parseFields } from './fields.js';

const html = [
  '<p style="text-transform:uppercase;">Prêt à partir</p>',
  '<p style="font-size:38px;">48 h à <span>[À compléter : ville]</span></p>',
  '<p style="color:red;">[À compléter : pourquoi cette ville]</p>',
  '<!--seego:top5--><p>[À compléter : bloc Top 5]</p><!--/seego:top5-->',
  '<p style="x">[À compléter : image de la mascotte]</p>',
  '<p style="y">[À compléter : ce que gagnent les premiers, ou supprimer ce paragraphe]</p>',
  '<a href="[À compléter : lien du compte Instagram]">Suivre</a>',
].join('');

describe('parseFields', () => {
  it('lists the placeholders outside data blocks, with their kind and section', () => {
    expect(
      parseFields(html).map(({ index, kind, optional, section }) => ({
        index,
        kind,
        optional,
        section,
      })),
    ).toEqual([
      { index: 0, kind: 'text', optional: false, section: 'Prêt à partir' },
      { index: 1, kind: 'text', optional: false, section: 'Prêt à partir' },
      { index: 2, kind: 'image', optional: false, section: 'Prêt à partir' },
      { index: 3, kind: 'text', optional: true, section: 'Prêt à partir' },
      { index: 4, kind: 'url', optional: false, section: 'Prêt à partir' },
    ]);
  });
});

describe('applyFields', () => {
  const hints = parseFields(html).map((f) => f.hint);
  const fill = (values: Record<number, string>, source = html) =>
    applyFields(
      source,
      Object.entries(values).map(([i, value]) => ({
        index: Number(i),
        hint: hints[Number(i)],
        value,
      })),
    );

  it('writes text, escaped, with line breaks', () => {
    const out = fill({ 0: 'Lisbonne', 1: 'Soleil & pastéis\nEn 2 h 30' });
    expect(out).toContain('<span><!--seego-field:');
    expect(out).toContain('-->Lisbonne<!--/seego-field--></span>');
    expect(out).toContain('<p style="color:red;">Soleil &#38; pastéis<br />En 2 h 30</p>');
    expect(out).not.toContain('[À compléter : ville]');
    expect(out).toContain('[À compléter : bloc Top 5]');
  });

  it('keeps filled fields editable', () => {
    const once = fill({ 0: 'Lisbonne' });
    const fields = parseFields(once);
    expect(fields[0]).toMatchObject({ value: 'Lisbonne', kind: 'text' });
    const twice = applyFields(once, [{ index: 0, hint: fields[0].hint, value: 'Porto' }]);
    expect(twice).toContain('-->Porto<!--/seego-field-->');
    expect(twice).not.toContain('Lisbonne');
  });

  it('puts the placeholder back when a required field is emptied', () => {
    const emptied = fill({ 1: '' }, fill({ 1: 'Texte' }));
    expect(emptied).toContain('<p style="color:red;">[À compléter : pourquoi cette ville]</p>');
  });

  it('removes an optional paragraph left empty, and can bring it back', () => {
    const out = fill({ 3: '' });
    expect(out).not.toContain('premiers');
    expect(parseFields(out)[3]).toMatchObject({ optional: true, value: '' });
    expect(fill({ 3: 'Un week-end offert' }, out)).toContain('<p style="y">Un week-end offert</p>');
  });

  it('turns an image field into a picture and checks links', () => {
    expect(fill({ 2: 'https://cdn.seego.fr/mascotte.png' })).toContain(
      '<img src="https://cdn.seego.fr/mascotte.png"',
    );
    const linked = fill({ 4: 'https://www.instagram.com/seego' });
    expect(linked).toContain('href="https://www.instagram.com/seego" data-seego-url=');
    // The link stays a field, at the same index, so it can be changed again.
    expect(parseFields(linked)[4]).toMatchObject({
      kind: 'url',
      value: 'https://www.instagram.com/seego',
    });
    expect(
      applyFields(linked, [
        { index: 4, hint: hints[4], value: 'https://www.instagram.com/seego.app' },
      ]),
    ).toContain('href="https://www.instagram.com/seego.app"');
    expect(() => fill({ 4: 'instagram.com/seego' })).toThrow(FieldError);
  });

  it('refuses values meant for a template that changed', () => {
    expect(() => applyFields(html, [{ index: 0, hint: 'autre', value: 'x' }])).toThrow(FieldError);
  });
});
