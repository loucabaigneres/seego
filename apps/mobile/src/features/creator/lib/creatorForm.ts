import type { RouterInputs } from '@/lib/trpc';

export type CreatorFormValues = {
  handle: string;
  instagram: string;
  tiktok: string;
  youtube: string;
  message: string;
};

type ApplyInput = RouterInputs['creator']['submitApplication'];

export type CreatorFormResult =
  | { ok: true; input: ApplyInput }
  | { ok: false; errors: Partial<Record<keyof CreatorFormValues, string>> };

// Same rules and messages as the API (`apps/api/src/trpc/schemas/creator.ts`).
const HANDLE_PATTERN = /^[a-z0-9._]{3,30}$/;
const MESSAGE_MAX = 1000;
const NETWORKS = [
  { key: 'instagram', label: 'Instagram', hosts: ['instagram.com'] },
  { key: 'tiktok', label: 'TikTok', hosts: ['tiktok.com'] },
  { key: 'youtube', label: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
] as const;

export const normalizeHandle = (raw: string) => raw.trim().replace(/^@/, '').toLowerCase();

function isProfileUrl(value: string, hosts: readonly string[]) {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
    );
  } catch {
    return false;
  }
}

/** Checks the « Devenir créateur » form before it is sent. */
export function validateCreatorForm(values: CreatorFormValues): CreatorFormResult {
  const errors: Partial<Record<keyof CreatorFormValues, string>> = {};
  const handle = normalizeHandle(values.handle);
  if (!HANDLE_PATTERN.test(handle)) {
    errors.handle = 'Handle invalide : 3 à 30 caractères, lettres, chiffres, point ou tiret bas.';
  }

  const socialLinks: ApplyInput['socialLinks'] = {};
  for (const { key, label, hosts } of NETWORKS) {
    const link = values[key].trim();
    if (!link) continue;
    if (isProfileUrl(link, hosts)) socialLinks[key] = link;
    else errors[key] = `Lien ${label} invalide.`;
  }
  if (
    Object.keys(socialLinks).length === 0 &&
    !errors.instagram &&
    !errors.tiktok &&
    !errors.youtube
  ) {
    errors.instagram = 'Ajoute au moins un lien Instagram, TikTok ou YouTube.';
  }

  const message = values.message.trim();
  if (!message) errors.message = 'Présente-toi en quelques mots.';
  else if (message.length > MESSAGE_MAX) errors.message = `${MESSAGE_MAX} caractères maximum.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, input: { handle, socialLinks, message } };
}
