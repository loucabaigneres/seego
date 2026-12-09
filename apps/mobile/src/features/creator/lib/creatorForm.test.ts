import { validateCreatorForm, type CreatorFormValues } from './creatorForm';

const values: CreatorFormValues = {
  handle: ' @Lea.EnRoute',
  instagram: '',
  tiktok: 'https://www.tiktok.com/@lea',
  youtube: '',
  message: 'Je voyage lentement.',
};

describe('validateCreatorForm', () => {
  it('normalises the handle and keeps only filled links', () => {
    const result = validateCreatorForm(values);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.handle).toBe('lea.enroute');
    expect(result.input.socialLinks).toEqual({ tiktok: 'https://www.tiktok.com/@lea' });
  });

  it('asks for at least one social link', () => {
    const result = validateCreatorForm({ ...values, tiktok: '' });
    expect(result).toEqual({
      ok: false,
      errors: { instagram: 'Ajoute au moins un lien Instagram, TikTok ou YouTube.' },
    });
  });

  it('rejects a link on another host', () => {
    const result = validateCreatorForm({ ...values, instagram: 'https://evil.com' });
    expect(result.ok || result.errors.instagram).toBe('Lien Instagram invalide.');
  });

  it('rejects an invalid handle and an empty message', () => {
    const result = validateCreatorForm({ ...values, handle: 'a b', message: '  ' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.handle).toBeDefined();
    expect(result.errors.message).toBe('Présente-toi en quelques mots.');
  });
});
