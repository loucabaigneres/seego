import { describe, expect, it } from 'vitest';
import { folderOf, sentName, titleOf, toSendName } from './folders.js';

describe('folderOf', () => {
  it('reads the folder from the name prefix', () => {
    expect(folderOf('Modèle · Top 5')).toBe('modele');
    expect(folderOf('À envoyer · Mascotte')).toBe('a-envoyer');
    expect(folderOf('Envoyé · 18/12/2026 · Wrapped')).toBe('envoye');
    expect(folderOf('Seego - Réinitialisation du mot de passe')).toBe('automatique');
  });
});

describe('titleOf', () => {
  it('strips the prefix and the send date', () => {
    expect(titleOf('Modèle · Top 5')).toBe('Top 5');
    expect(titleOf('À envoyer · Top 5 · semaine du 14/12')).toBe('Top 5 · semaine du 14/12');
    expect(titleOf('Envoyé · 18/12/2026 · Top 5 · semaine du 14/12')).toBe(
      'Top 5 · semaine du 14/12',
    );
  });
});

describe('names', () => {
  it('moves an edition from "À envoyer" to "Envoyé"', () => {
    const name = toSendName('Wrapped 2026');
    expect(name).toBe('À envoyer · Wrapped 2026');
    expect(sentName(name, new Date('2026-12-18T09:00:00Z'))).toBe(
      'Envoyé · 18/12/2026 · Wrapped 2026',
    );
  });
});

describe('name length', () => {
  it('keeps every name within the 50 characters Resend accepts', () => {
    const long = 'Annonce de sortie de l’application mobile de Seego';
    expect(toSendName(long).length).toBeLessThanOrEqual(50);
    expect(toSendName(long).endsWith('…')).toBe(true);
    const sent = sentName(toSendName(long), new Date('2026-12-18T09:00:00Z'));
    expect(sent.length).toBeLessThanOrEqual(50);
    expect(sent.startsWith('Envoyé · 18/12/2026 · Annonce')).toBe(true);
  });
});
