import { z } from 'zod';
import { HANDLE_PATTERN, normalizeHandle } from '../../lib/creatorRoles.js';

export const handleSchema = z
  .string()
  .transform(normalizeHandle)
  .pipe(
    z
      .string()
      .regex(
        HANDLE_PATTERN,
        'Handle invalide : 3 à 30 caractères, lettres, chiffres, point ou tiret bas.',
      ),
  );

/** https URL on one of the given hosts (or a subdomain, e.g. www.). */
const profileUrl = (hosts: string[], label: string) =>
  z
    .string()
    .trim()
    .max(300)
    .refine((value) => {
      try {
        const url = new URL(value);
        return (
          url.protocol === 'https:' &&
          hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
        );
      } catch {
        return false;
      }
    }, `Lien ${label} invalide.`);

// Empty fields from the form mean "no link".
const optional = (schema: z.ZodType<string>) =>
  z
    .union([z.literal(''), schema])
    .optional()
    .transform((value) => value || undefined);

export const socialLinksSchema = z.object({
  instagram: optional(profileUrl(['instagram.com'], 'Instagram')),
  tiktok: optional(profileUrl(['tiktok.com'], 'TikTok')),
  youtube: optional(profileUrl(['youtube.com', 'youtu.be'], 'YouTube')),
});

export const applyCreatorSchema = z.object({
  handle: handleSchema,
  socialLinks: socialLinksSchema.refine(
    (links) => Boolean(links.instagram || links.tiktok || links.youtube),
    'Ajoute au moins un lien Instagram, TikTok ou YouTube.',
  ),
  message: z.string().trim().min(1, 'Présente-toi en quelques mots.').max(1000),
});
