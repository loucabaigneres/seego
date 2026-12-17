import { describe, expect, it } from 'vitest';
import { applyMascotWords, readMascotWords } from './mascot.js';

const GAP = '<tr><td style="height:16px;line-height:16px;font-size:16px;">&nbsp;</td></tr>';
const html = `<table><tr><td>Titre</td></tr>${GAP}<tr><td>Top 5</td></tr></table>`;
const mascot = { name: 'Gaspard', imageUrl: 'https://www.seego.fr/mascotte.png' };

describe('mascot note', () => {
  it('goes right after the title card and can be read back', () => {
    const out = applyMascotWords(html, mascot, 'Salut & bon voyage !');
    expect(out.indexOf('Le mot de Gaspard')).toBeGreaterThan(out.indexOf('Titre'));
    expect(out.indexOf('Le mot de Gaspard')).toBeLessThan(out.indexOf('Top 5'));
    expect(out).toContain('Salut &#38; bon voyage !');
    expect(readMascotWords(out)).toBe('Salut & bon voyage !');
  });

  it('is replaced, not duplicated, when written again', () => {
    const once = applyMascotWords(html, mascot, 'Premier mot');
    const twice = applyMascotWords(once, mascot, 'Second mot');
    expect(twice.match(/Le mot de Gaspard/g)).toHaveLength(1);
    expect(readMascotWords(twice)).toBe('Second mot');
  });

  it('disappears when emptied', () => {
    const out = applyMascotWords(applyMascotWords(html, mascot, 'Un mot'), mascot, '  ');
    expect(out).not.toContain('Le mot de');
    expect(readMascotWords(out)).toBe('');
    expect(applyMascotWords(html, mascot, '')).toBe(html);
  });
});
