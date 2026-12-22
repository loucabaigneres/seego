import { z } from 'zod';
import { handleSchema } from './creator.js';

export const waitlistStatusSchema = z.enum(['all', 'subscribed', 'unsubscribed']);

export const listWaitlistLeadsSchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
  // Recherche partielle (insensible à la casse) sur l'e-mail.
  search: z.string().trim().max(254).optional(),
  status: waitlistStatusSchema.default('all'),
});

const email = z.string().trim().toLowerCase().max(255).pipe(z.email());
// Re-authentication: every role change asks for the acting admin's password.
const password = z.string().min(1).max(128);

export const lookupAdminCandidateSchema = z.object({ email });

export const grantAdminSchema = z.object({
  userId: z.string().min(1),
  // Typed again by hand in the confirmation step, compared server-side with the account's e-mail.
  confirmEmail: email,
  password,
});

// Resend identifiers (templates also accept their alias).
const resendId = z.string().trim().min(1).max(100);

export const emailTemplateSchema = z.object({ templateId: resendId });

export const createBroadcastSchema = z.object({
  templateId: resendId,
  name: z.string().trim().min(1).max(120),
});

/** Word the admin types by hand before a broadcast goes to the whole segment. */
export const BROADCAST_CONFIRMATION_WORD = 'ENVOYER';

export const sendBroadcastSchema = z.object({
  broadcastId: resendId,
  confirmation: z.literal(BROADCAST_CONFIRMATION_WORD, {
    error: `Tape ${BROADCAST_CONFIRMATION_WORD} pour confirmer l’envoi.`,
  }),
});

export const removeBroadcastSchema = z.object({ broadcastId: resendId });

export const revokeAdminSchema = z.object({
  userId: z.string().min(1),
  password,
});

export const approveCreatorSchema = z.object({ applicationId: z.uuid(), handle: handleSchema });

export const rejectCreatorSchema = z.object({
  applicationId: z.uuid(),
  reason: z.string().trim().min(1, 'Indique un motif.').max(500),
});

export const grantCreatorSchema = z.object({
  userId: z.string().min(1),
  // Typed again by hand, compared server-side with the account's e-mail.
  confirmEmail: email,
  handle: handleSchema,
});

export const revokeCreatorSchema = z.object({ userId: z.string().min(1) });
// Newsletter (`admin.newsletter.*`)

const pollOptionLabel = z.string().trim().min(1).max(60);

export const createPollSchema = z.object({
  question: z.string().trim().min(3).max(140),
  options: z.array(pollOptionLabel).min(2).max(4),
});

export const pollIdSchema = z.object({ pollId: z.uuid() });

/** What the editor puts in the marked blocks of an edition; omitted = left as is. */
export const editionDataSchema = z.object({
  figure: z
    .object({ value: z.string().trim().min(1).max(20), label: z.string().trim().min(1).max(160) })
    .optional(),
  // A poll written right in the editor: saved with the e-mail (see `admin.newsletter`).
  poll: z
    .object({
      question: z.string().trim().max(140),
      options: z.array(z.string().trim().max(60)).max(4),
    })
    .optional(),
  resultsPollId: z.uuid().optional(),
  wrappedYear: z.number().int().min(2025).max(2100).optional(),
  mascotWords: z.string().max(600).optional(),
});

export const prepareEditionSchema = z.object({
  modelId: resendId,
  title: z.string().trim().min(1).max(100),
});

const fieldValueSchema = z.object({
  index: z.number().int().min(0),
  hint: z.string().max(500),
  value: z.string().max(5000),
});

/** What the newsletter editor sends: the texts written by hand and the data to put in. */
export const editionDraftSchema = editionDataSchema.extend({
  templateId: resendId,
  subject: z.string().trim().min(1).max(200).optional(),
  fields: z.array(fieldValueSchema).max(60).default([]),
});

export const sendEditionSchema = editionDraftSchema.extend({
  confirmation: z.literal(BROADCAST_CONFIRMATION_WORD, {
    error: `Tape ${BROADCAST_CONFIRMATION_WORD} pour confirmer l’envoi.`,
  }),
});

/** Scheduling can be cancelled until the date, so it asks for no confirmation word. */
export const scheduleEditionSchema = editionDraftSchema.extend({
  scheduledAt: z.iso.datetime({ offset: true, error: 'Date d’envoi invalide.' }),
});
