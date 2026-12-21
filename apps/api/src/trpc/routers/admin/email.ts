import { newsletterBroadcasts, waitlistLeads } from '@seego/database';
import { TRPCError } from '@trpc/server';
import { and, count, eq, isNotNull, isNull } from 'drizzle-orm';
import { FROM_MARKETING, resend } from '../../../lib/email.js';
import { blocksIn, TODO_MARK } from '../../../lib/newsletter/blocks.js';
import { folderOf, sentName, titleOf } from '../../../lib/newsletter/folders.js';
import { pendingSchedule, scheduleIssue } from '../../../lib/newsletter/schedule.js';
import {
  isNewsletterSyncEnabled,
  listResendContacts,
  newsletterSegmentId,
  ResendApiError,
  resendCall,
  syncWaitlistToResend,
  UNSUBSCRIBE_URL_PROPERTY,
} from '../../../lib/newsletter.js';
import type { db as appDb } from '../../../lib/db.js';
import { adminProcedure, createTRPCRouter } from '../../init.js';
import {
  createBroadcastSchema,
  emailTemplateSchema,
  removeBroadcastSchema,
  sendBroadcastSchema,
} from '../../schemas/admin.js';

/**
 * Which unsubscribe link a template carries:
 * - `seego`: `{{{contact.unsubscribe_url}}}`, our branded /unsubscribe page (preferred);
 * - `resend`: `{{{RESEND_UNSUBSCRIBE_URL}}}`, Resend's hosted page (synced back by the webhook);
 * - `variable`: `{{{UNSUBSCRIBE_URL}}}`, filled by the API in transactional sends only.
 */
function unsubscribeLinkKind(html: string) {
  if (html.includes(`contact.${UNSUBSCRIBE_URL_PROPERTY}`)) return 'seego' as const;
  if (html.includes('RESEND_UNSUBSCRIBE_URL')) return 'resend' as const;
  if (html.includes('{{{UNSUBSCRIBE_URL')) return 'variable' as const;
  return null;
}

/** Runs a Resend call and turns its failure into a tRPC error with a readable message. */
export async function viaResend<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof TRPCError) throw err;
    if (err instanceof ResendApiError) {
      if (err.code === 'restricted_api_key') {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message:
            'La clé RESEND_API_KEY de l’API n’a que l’accès « Sending » : il faut une clé « Full access » pour lire les contacts, templates et campagnes.',
          cause: err,
        });
      }
      throw new TRPCError({
        code: err.code === 'not_found' ? 'NOT_FOUND' : 'INTERNAL_SERVER_ERROR',
        message: `Resend : ${err.message}`,
        cause: err,
      });
    }
    throw err;
  }
}

type Database = typeof appDb;

export function requireSegment() {
  if (!newsletterSegmentId) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Campagnes désactivées sur cet environnement (RESEND_WAITLIST_SEGMENT_ID absent).',
    });
  }
  return newsletterSegmentId;
}

/**
 * A template can become a broadcast when it needs no variable of ours (a broadcast only fills
 * Resend's reserved ones and contact properties) and carries an unsubscribe link, mandatory
 * for any newsletter.
 */
export function broadcastReadiness(template: {
  name: string;
  status: string;
  subject: string | null;
  html: string;
  variables: { key: string }[] | null;
}) {
  const issues: string[] = [];
  if (folderOf(template.name) === 'modele') {
    issues.push('C’est un modèle : prépare une édition à partir de lui');
  }
  if (template.html.includes(TODO_MARK) || template.subject?.includes(TODO_MARK)) {
    issues.push('Il reste du texte « [À compléter] »');
  }
  if (template.status !== 'published') issues.push('Template non publié');
  if (!template.subject) issues.push('Pas d’objet');
  const link = unsubscribeLinkKind(template.html);
  if (link !== 'seego' && link !== 'resend') {
    issues.push('Pas de lien de désinscription {{{contact.unsubscribe_url}}}');
  }
  if ((template.variables ?? []).length > 0) issues.push('Utilise des variables personnalisées');
  return issues;
}

/**
 * Files the template of a sent broadcast under "Envoyé · <date> · …". Best effort: the e-mail
 * is already gone, a failed rename must not report the send as failed. The broadcast is only
 * marked as filed afterwards, so a failure is retried by `fileSentBroadcasts`.
 */
async function moveToSent(db: Database, broadcastId: string, sentAt = new Date()) {
  try {
    const [row] = await db
      .select({ templateId: newsletterBroadcasts.templateId })
      .from(newsletterBroadcasts)
      .where(eq(newsletterBroadcasts.broadcastId, broadcastId));
    if (!row) return;
    const template = await resendCall(() => resend.templates.get(row.templateId)).catch(
      (err: unknown) => {
        // Template deleted since: nothing left to file.
        if (err instanceof ResendApiError && err.code === 'not_found') return null;
        throw err;
      },
    );
    if (template && folderOf(template.name) === 'a-envoyer') {
      await resendCall(() =>
        resend.templates.update(template.id, { name: sentName(template.name, sentAt) }),
      );
    }
    await db
      .update(newsletterBroadcasts)
      .set({ sentAt })
      .where(eq(newsletterBroadcasts.broadcastId, broadcastId));
  } catch (err) {
    console.error('[newsletter] could not file the sent template:', err);
  }
}

/**
 * Catches up with Resend on the broadcasts not filed yet: files those that went out since (a
 * scheduled one leaves without us) and returns the date of those still waiting, by template.
 */
async function fileSentBroadcasts(db: Database) {
  const scheduled = new Map<string, string>();
  const pending = await db
    .select({
      broadcastId: newsletterBroadcasts.broadcastId,
      templateId: newsletterBroadcasts.templateId,
    })
    .from(newsletterBroadcasts)
    .where(isNull(newsletterBroadcasts.sentAt));
  if (pending.length === 0) return scheduled;

  const { data } = await resendCall(() => resend.broadcasts.list({ limit: 100 }));
  const byId = new Map(data.map((broadcast) => [broadcast.id, broadcast]));
  for (const { broadcastId, templateId } of pending) {
    const broadcast = byId.get(broadcastId);
    if (!broadcast) continue;
    if (broadcast.status === 'sent') {
      await moveToSent(
        db,
        broadcastId,
        broadcast.sent_at ? new Date(broadcast.sent_at) : undefined,
      );
      continue;
    }
    const date = pendingSchedule(broadcast);
    if (date) scheduled.set(templateId, date);
  }
  return scheduled;
}

/** The broadcast of this template waiting for its date, if any. */
export async function scheduledBroadcastOf(db: Database, templateId: string) {
  const rows = await db
    .select({ broadcastId: newsletterBroadcasts.broadcastId })
    .from(newsletterBroadcasts)
    .where(
      and(eq(newsletterBroadcasts.templateId, templateId), isNull(newsletterBroadcasts.sentAt)),
    );
  for (const { broadcastId } of rows) {
    const broadcast = await resendCall(() => resend.broadcasts.get(broadcastId)).catch(
      (err: unknown) => {
        if (err instanceof ResendApiError && err.code === 'not_found') return null;
        throw err;
      },
    );
    const scheduledAt = broadcast && pendingSchedule(broadcast);
    if (scheduledAt) return { broadcastId, scheduledAt };
  }
  return null;
}

/** A scheduled broadcast is a frozen copy: its template must not change or go out twice. */
export async function requireNotScheduled(db: Database, templateId: string) {
  if (await scheduledBroadcastOf(db, templateId)) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: 'Ce mail est programmé : annule d’abord la programmation.',
    });
  }
}

/** Draft broadcast to the waitlist segment from a template ready to go. Sends nothing. */
export async function createWaitlistBroadcast(db: Database, templateId: string, name: string) {
  const segmentId = requireSegment();
  await requireNotScheduled(db, templateId);
  const template = await resendCall(() => resend.templates.get(templateId));
  const issues = broadcastReadiness(template);
  if (issues.length > 0) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Template inutilisable pour une campagne : ${issues.join(', ')}.`,
    });
  }
  const created = await resendCall(() =>
    resend.broadcasts.create({
      name,
      segmentId,
      from: FROM_MARKETING,
      subject: template.subject ?? '',
      html: template.html,
      ...(template.text ? { text: template.text } : {}),
      send: false,
    }),
  );
  // Refreshes every contact's properties (referral rank, vote token) before the send.
  // Best effort: the import runs on Resend's side, a failure leaves the previous values.
  await syncWaitlistToResend(db).catch((err: unknown) =>
    console.error('[newsletter] contact sync before broadcast failed:', err),
  );
  // Remembers the template, so it moves to the "Envoyés" folder once the broadcast is sent.
  await db
    .insert(newsletterBroadcasts)
    .values({ broadcastId: created.id, templateId: template.id })
    .onConflictDoNothing();
  return { id: created.id };
}

/**
 * Sends a draft broadcast of the waitlist segment: right away (its template is then filed), or
 * at `scheduledAt` (filed by `fileSentBroadcasts` once it is gone).
 */
export async function sendWaitlistBroadcast(db: Database, broadcastId: string, scheduledAt?: Date) {
  const segmentId = requireSegment();
  const issue = scheduledAt && scheduleIssue(scheduledAt);
  if (issue) throw new TRPCError({ code: 'BAD_REQUEST', message: issue });
  const broadcast = await resendCall(() => resend.broadcasts.get(broadcastId));
  if (broadcast.status !== 'draft') {
    throw new TRPCError({ code: 'CONFLICT', message: 'Cette campagne a déjà été envoyée.' });
  }
  if (broadcast.segment_id !== segmentId) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Cette campagne ne cible pas le segment Waitlist.',
    });
  }
  const sent = await resendCall(() =>
    resend.broadcasts.send(
      broadcast.id,
      scheduledAt ? { scheduledAt: scheduledAt.toISOString() } : undefined,
    ),
  );
  if (!scheduledAt) await moveToSent(db, broadcast.id);
  return { id: sent.id };
}

/** `admin.email.*`: newsletter audience, templates and broadcasts on Resend. */
export const emailAdminRouter = createTRPCRouter({
  /** Audience counts on both sides and the state of the last contact import. */
  overview: adminProcedure.query(async ({ ctx }) => {
    const [[{ total }], [{ unsubscribed }]] = await Promise.all([
      ctx.db.select({ total: count() }).from(waitlistLeads),
      ctx.db
        .select({ unsubscribed: count() })
        .from(waitlistLeads)
        .where(isNotNull(waitlistLeads.unsubscribedAt)),
    ]);
    const leads = { total, subscribed: total - unsubscribed, unsubscribed };

    if (!isNewsletterSyncEnabled() || !newsletterSegmentId) {
      return { syncEnabled: false as const, leads, audience: null, lastImport: null };
    }
    const segmentId = newsletterSegmentId;

    return viaResend(async () => {
      const { contacts, truncated } = await listResendContacts(segmentId);
      const imports = await resendCall(() => resend.contacts.imports.list({ limit: 1 }));
      const last = imports.data[0];
      const audienceUnsubscribed = contacts.filter((c) => c.unsubscribed).length;
      return {
        syncEnabled: true as const,
        leads,
        audience: {
          segmentId,
          total: contacts.length,
          subscribed: contacts.length - audienceUnsubscribed,
          unsubscribed: audienceUnsubscribed,
          truncated,
        },
        lastImport: last
          ? {
              id: last.id,
              status: last.status,
              createdAt: last.created_at,
              completedAt: last.completed_at,
              counts: last.counts,
            }
          : null,
      };
    });
  }),

  /** Pushes every waitlist lead (with its opt-out state) to the Resend segment. */
  sync: adminProcedure.mutation(async ({ ctx }) => {
    requireSegment();
    return viaResend(() => syncWaitlistToResend(ctx.db));
  }),

  /** Resend templates, with whether each can be turned into a broadcast. */
  templates: adminProcedure.query(({ ctx }) =>
    viaResend(async () => {
      const scheduled = await fileSentBroadcasts(ctx.db);
      const list = await resendCall(() => resend.templates.list({ limit: 100 }));
      const full = [];
      // The list has no HTML: read 4 at a time (resendCall retries when Resend rate-limits).
      for (let i = 0; i < list.data.length; i += 4) {
        full.push(
          ...(await Promise.all(
            list.data
              .slice(i, i + 4)
              .map((item) => resendCall(() => resend.templates.get(item.id))),
          )),
        );
      }
      const templates = full.map((template) => {
        const broadcastIssues = broadcastReadiness(template);
        return {
          id: template.id,
          name: template.name,
          folder: folderOf(template.name),
          title: titleOf(template.name),
          blocks: blocksIn(template.html),
          alias: template.alias,
          status: template.status,
          subject: template.subject,
          from: template.from,
          updatedAt: template.updated_at,
          /** Set while a broadcast of this template waits for its date. */
          scheduledAt: scheduled.get(template.id) ?? null,
          hasUnpublishedVersions: template.has_unpublished_versions,
          variables: (template.variables ?? []).map((v) => v.key),
          unsubscribeLink: unsubscribeLinkKind(template.html),
          broadcastIssues,
        };
      });
      return { templates };
    }),
  ),

  /** Broadcasts of the account, newest first. */
  broadcasts: adminProcedure.query(() =>
    viaResend(async () => {
      const list = await resendCall(() => resend.broadcasts.list({ limit: 100 }));
      return {
        broadcasts: list.data.map((b) => ({
          id: b.id,
          name: b.name,
          status: b.status,
          segmentId: b.segment_id,
          createdAt: b.created_at,
          /** Set while the broadcast waits for its date. */
          scheduledAt: pendingSchedule(b),
          sentAt: b.sent_at,
          targetsWaitlist: b.segment_id !== null && b.segment_id === newsletterSegmentId,
        })),
      };
    }),
  ),

  /** Creates a draft broadcast to the waitlist segment from a published template. Sends nothing. */
  createBroadcast: adminProcedure
    .input(createBroadcastSchema)
    .mutation(({ ctx, input }) =>
      viaResend(() => createWaitlistBroadcast(ctx.db, input.templateId, input.name)),
    ),

  /**
   * Sends a draft broadcast to the whole waitlist segment, right away. Guarded by a confirmation
   * word typed by hand; only drafts targeting the waitlist segment can go out from here.
   */
  sendBroadcast: adminProcedure
    .input(sendBroadcastSchema)
    .mutation(({ ctx, input }) =>
      viaResend(() => sendWaitlistBroadcast(ctx.db, input.broadcastId)),
    ),

  /**
   * Cancels a scheduled broadcast before it goes out. The broadcast is deleted (Resend would
   * keep it as a draft, a stale copy of the e-mail) and its template can be edited again.
   */
  cancelBroadcast: adminProcedure.input(removeBroadcastSchema).mutation(({ ctx, input }) => {
    const segmentId = requireSegment();
    return viaResend(async () => {
      const broadcast = await resendCall(() => resend.broadcasts.get(input.broadcastId));
      if (broadcast.segment_id !== segmentId || !pendingSchedule(broadcast)) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Cette campagne n’est pas (ou plus) programmée.',
        });
      }
      await resendCall(() => resend.broadcasts.cancel(broadcast.id));
      // The send is stopped: a leftover draft is harmless and can be deleted by hand.
      await resendCall(() => resend.broadcasts.remove(broadcast.id)).catch((err: unknown) =>
        console.error('[newsletter] could not delete the cancelled broadcast:', err),
      );
      await ctx.db
        .delete(newsletterBroadcasts)
        .where(eq(newsletterBroadcasts.broadcastId, broadcast.id));
      return { id: broadcast.id };
    });
  }),

  /** Deletes a draft broadcast (Resend refuses to delete sent ones). */
  removeBroadcast: adminProcedure.input(removeBroadcastSchema).mutation(({ input }) =>
    viaResend(async () => {
      const broadcast = await resendCall(() => resend.broadcasts.get(input.broadcastId));
      if (broadcast.status !== 'draft') {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Seuls les brouillons peuvent être supprimés.',
        });
      }
      await resendCall(() => resend.broadcasts.remove(broadcast.id));
      return { id: broadcast.id };
    }),
  ),

  /**
   * Sends one template to the signed-in admin only, to check its rendering. Variables take their
   * fallback values; Resend's unsubscribe placeholder is only filled in real broadcasts.
   */
  sendTest: adminProcedure.input(emailTemplateSchema).mutation(({ ctx, input }) =>
    viaResend(async () => {
      const template = await resendCall(() => resend.templates.get(input.templateId));
      if (template.status !== 'published') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Publie le template sur Resend avant de l’envoyer en test.',
        });
      }
      const sent = await resendCall(() =>
        resend.emails.send({
          from: template.from ?? FROM_MARKETING,
          to: ctx.user.email,
          subject: `[Test] ${template.subject ?? template.name}`,
          template: { id: template.id },
        }),
      );
      return { id: sent.id, to: ctx.user.email };
    }),
  ),
});
