import { newsletterPolls, newsletterVotes } from '@seego/database';
import { TRPCError } from '@trpc/server';
import { count, desc, eq, inArray } from 'drizzle-orm';
import { env } from '../../../env.js';
import type { db as appDb } from '../../../lib/db.js';
import {
  type BlockKey,
  blocksIn,
  blockStates,
  fillBlocks,
  renderFigure,
  renderPlaces,
  renderPoll,
  renderPollResults,
  renderWrapped,
} from '../../../lib/newsletter/blocks.js';
import {
  applyFields,
  FieldError,
  parseFields,
  withSampleContact,
} from '../../../lib/newsletter/fields.js';
import { folderOf, titleOf, toSendName } from '../../../lib/newsletter/folders.js';
import { scheduleIssue } from '../../../lib/newsletter/schedule.js';
import { applyMascotWords, type Mascot, readMascotWords } from '../../../lib/newsletter/mascot.js';
import { lastWeek, topLikedPlaces, weeklyFigures, wrapped } from '../../../lib/newsletter/stats.js';
import { contactProperties, resendCall } from '../../../lib/newsletter.js';
import { FROM_MARKETING, REPLY_TO, resend } from '../../../lib/email.js';
import { loadLeaderboard } from '../../../lib/referral.js';
import { adminProcedure, createTRPCRouter } from '../../init.js';
import {
  createPollSchema,
  editionDataSchema,
  editionDraftSchema,
  emailTemplateSchema,
  pollIdSchema,
  prepareEditionSchema,
  scheduleEditionSchema,
  sendEditionSchema,
} from '../../schemas/admin.js';
import {
  broadcastReadiness,
  createWaitlistBroadcast,
  requireNotScheduled,
  scheduledBroadcastOf,
  sendWaitlistBroadcast,
  viaResend,
} from './email.js';
import type { z } from 'zod';

type Database = typeof appDb;

async function pollWithCounts(db: Database, pollId: string) {
  const [poll] = await db.select().from(newsletterPolls).where(eq(newsletterPolls.id, pollId));
  if (!poll) throw new TRPCError({ code: 'NOT_FOUND', message: 'Sondage introuvable.' });
  const rows = await db
    .select({ key: newsletterVotes.optionKey, votes: count() })
    .from(newsletterVotes)
    .where(eq(newsletterVotes.pollId, pollId))
    .groupBy(newsletterVotes.optionKey);
  return { poll, counts: Object.fromEntries(rows.map((r) => [r.key, Number(r.votes)])) };
}

/**
 * HTML of every data block the template marks and the input can fill. The poll is apart
 * (`editorPoll`): saving it writes to the database.
 */
async function buildBlocks(
  db: Database,
  html: string,
  input: z.infer<typeof editionDataSchema>,
): Promise<Partial<Record<BlockKey, string>>> {
  const marked = new Set(blocksIn(html));
  const blocks: Partial<Record<BlockKey, string>> = {};
  if (marked.has('top5')) blocks.top5 = renderPlaces(await topLikedPlaces(db, lastWeek()));
  if (marked.has('chiffre') && input.figure) {
    blocks.chiffre = renderFigure(input.figure.value, input.figure.label);
  }
  if (marked.has('resultat-sondage') && input.resultsPollId) {
    const { poll, counts } = await pollWithCounts(db, input.resultsPollId);
    blocks['resultat-sondage'] = renderPollResults(poll, counts);
  }
  if (marked.has('wrapped') && input.wrappedYear) {
    blocks.wrapped = renderWrapped(await wrapped(db, input.wrappedYear));
  }
  return blocks;
}

type Draft = z.infer<typeof editionDraftSchema>;

const getTemplate = (id: string) => resendCall(() => resend.templates.get(id));

/** The mascot signing "Le mot de …", when the API is configured with one. */
const mascot: Mascot | null =
  env.MASCOT_NAME && env.MASCOT_IMAGE_URL
    ? { name: env.MASCOT_NAME, imageUrl: env.MASCOT_IMAGE_URL }
    : null;

const SONDAGE = /<!--seego:sondage-->([\s\S]*?)<!--\/seego:sondage-->/;
const POLL_ID = /\/vote\/([0-9a-f-]{36})\//;

/** Id of the poll whose buttons are in the e-mail, if any. */
const pollIdIn = (html: string) => POLL_ID.exec(SONDAGE.exec(html)?.[1] ?? '')?.[1] ?? null;

const pollOptions = (labels: string[]) =>
  labels
    .map((label) => label.trim())
    .filter(Boolean)
    .map((label, i) => ({ key: String.fromCharCode(97 + i), label }));

/**
 * The poll written in the editor. Saving reuses the poll already in the e-mail while nobody has
 * voted (so each save does not make a new one), otherwise creates one. A preview saves nothing.
 */
async function editorPoll(
  db: Database,
  html: string,
  input: NonNullable<Draft['poll']>,
  persist: boolean,
) {
  const options = pollOptions(input.options);
  if (input.question.length < 3 || options.length < 2) return null;
  const current = pollIdIn(html);
  if (!persist) return { id: current ?? 'apercu', question: input.question, options };
  if (current) {
    const { poll, counts } = await pollWithCounts(db, current).catch(() => ({
      poll: null,
      counts: {},
    }));
    const voted = Object.values(counts).some((n) => n > 0);
    if (poll && !poll.closedAt && !voted) {
      await db
        .update(newsletterPolls)
        .set({ question: input.question, options })
        .where(eq(newsletterPolls.id, current));
      return { id: current, question: input.question, options };
    }
  }
  const [created] = await db
    .insert(newsletterPolls)
    .values({ question: input.question, options })
    .returning({ id: newsletterPolls.id });
  return { id: created.id, question: input.question, options };
}

/** The edition with the editor's texts and data applied; `persist` also saves the poll. */
async function renderDraft(db: Database, input: Draft, persist = false) {
  const template = await getTemplate(input.templateId);
  if (folderOf(template.name) !== 'a-envoyer') {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Seuls les mails du dossier « À envoyer » se modifient ici.',
    });
  }
  let html: string;
  try {
    html = applyFields(template.html, input.fields);
  } catch (err) {
    if (err instanceof FieldError) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
    }
    throw err;
  }
  const blocks = await buildBlocks(db, html, input);
  if (input.poll && blocksIn(html).includes('sondage')) {
    const poll = await editorPoll(db, html, input.poll, persist);
    if (poll) blocks.sondage = renderPoll(poll, env.BETTER_AUTH_URL);
  }
  html = fillBlocks(html, blocks).html;
  if (mascot && input.mascotWords !== undefined) {
    html = applyMascotWords(html, mascot, input.mascotWords);
  }
  return { template, html, subject: input.subject ?? template.subject ?? '' };
}

/** Saves the draft on Resend and publishes it, so it can be tested and sent. */
async function saveDraft(db: Database, input: Draft) {
  await requireNotScheduled(db, input.templateId);
  const { template, html, subject } = await renderDraft(db, input, true);
  await resendCall(() => resend.templates.update(template.id, { html, subject }));
  await resendCall(() => resend.templates.publish(template.id));
  return { template, html, subject };
}

/** Saves the edition and makes its broadcast, ready to be sent or scheduled. */
async function prepareBroadcast(db: Database, input: Draft) {
  const { template } = await saveDraft(db, input);
  const saved = await getTemplate(template.id);
  const issues = broadcastReadiness(saved);
  if (issues.length > 0) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Pas encore prêt : ${issues.join(', ')}.`,
    });
  }
  return createWaitlistBroadcast(db, saved.id, titleOf(saved.name));
}

/** What the editor shows for one edition. */
async function describeEdition(db: Database, template: Awaited<ReturnType<typeof getTemplate>>) {
  const fields = parseFields(template.html);
  const subjectTodo = !template.subject || template.subject.includes('[À compléter');
  const blocks = blockStates(template.html);
  const pollId = pollIdIn(template.html);
  const poll = pollId
    ? await db
        .select({ question: newsletterPolls.question, options: newsletterPolls.options })
        .from(newsletterPolls)
        .where(eq(newsletterPolls.id, pollId))
        .then(([row]) => row ?? null)
    : null;
  return {
    id: template.id,
    title: titleOf(template.name),
    folder: folderOf(template.name),
    subject: template.subject ?? '',
    subjectTodo,
    fields,
    blocks,
    poll: poll && { question: poll.question, options: poll.options.map((o) => o.label) },
    mascot,
    mascotWords: readMascotWords(template.html),
    /** The broadcast waiting for its date: the edition is then read-only. */
    scheduled: await scheduledBroadcastOf(db, template.id),
    published: template.status === 'published' && !template.has_unpublished_versions,
  };
}

/** `admin.newsletter.*`: data, polls, referral leaderboard and editions of the newsletter. */
export const newsletterAdminRouter = createTRPCRouter({
  /** What the weekly newsletter can show: Top 5 of the last 7 days and figure ideas. */
  weekData: adminProcedure.query(async ({ ctx }) => {
    const period = lastWeek();
    const [top5, figures] = await Promise.all([
      topLikedPlaces(ctx.db, period),
      weeklyFigures(ctx.db, period),
    ]);
    return { from: period.from, to: period.to, top5, figures };
  }),

  /** Every poll, newest first, with its votes per answer. */
  polls: adminProcedure.query(async ({ ctx }) => {
    const polls = await ctx.db
      .select()
      .from(newsletterPolls)
      .orderBy(desc(newsletterPolls.createdAt));
    const ids = polls.map((p) => p.id);
    const rows =
      ids.length === 0
        ? []
        : await ctx.db
            .select({
              pollId: newsletterVotes.pollId,
              key: newsletterVotes.optionKey,
              votes: count(),
            })
            .from(newsletterVotes)
            .where(inArray(newsletterVotes.pollId, ids))
            .groupBy(newsletterVotes.pollId, newsletterVotes.optionKey);
    return polls.map((poll) => {
      const counts = Object.fromEntries(
        rows.filter((r) => r.pollId === poll.id).map((r) => [r.key, Number(r.votes)]),
      );
      const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
      return { ...poll, counts, total };
    });
  }),

  createPoll: adminProcedure.input(createPollSchema).mutation(async ({ ctx, input }) => {
    const [poll] = await ctx.db
      .insert(newsletterPolls)
      .values({ question: input.question, options: pollOptions(input.options) })
      .returning({ id: newsletterPolls.id });
    return poll;
  }),

  /** Stops the votes (the links then show "Vote terminé"). */
  closePoll: adminProcedure.input(pollIdSchema).mutation(async ({ ctx, input }) => {
    await ctx.db
      .update(newsletterPolls)
      .set({ closedAt: new Date() })
      .where(eq(newsletterPolls.id, input.pollId));
    return { id: input.pollId };
  }),

  /** Top of the referral leaderboard and overall counts. */
  leaderboard: adminProcedure.query(async ({ ctx }) => {
    const entries = await loadLeaderboard(ctx.db);
    const ranked = entries.filter((e) => e.rank !== null);
    return {
      members: entries.length,
      referrers: ranked.length,
      referrals: ranked.reduce((sum, e) => sum + e.referrals, 0),
      top: ranked.slice(0, 20).map(({ email, referrals, rank }) => ({ email, referrals, rank })),
    };
  }),

  /** Copies a "Modèle" template into a new edition of the "À envoyer" folder. */
  prepareEdition: adminProcedure.input(prepareEditionSchema).mutation(({ input }) =>
    viaResend(async () => {
      const model = await getTemplate(input.modelId);
      if (folderOf(model.name) !== 'modele') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Une édition se prépare à partir d’un modèle.',
        });
      }
      const copy = await resendCall(() => Promise.resolve(resend.templates.duplicate(model.id)));
      // The copy gets no alias: aliases are unique, the model keeps its own. If it cannot be
      // renamed, it is removed: left as is, it would show up as a second model.
      try {
        await resendCall(() => resend.templates.update(copy.id, { name: toSendName(input.title) }));
      } catch (err) {
        await resendCall(() => resend.templates.remove(copy.id)).catch(() => undefined);
        throw err;
      }
      return { id: copy.id };
    }),
  ),

  /** Deletes a draft of the "À envoyer" folder (a model or a sent e-mail cannot be deleted). */
  removeEdition: adminProcedure.input(emailTemplateSchema).mutation(({ ctx, input }) =>
    viaResend(async () => {
      await requireNotScheduled(ctx.db, input.templateId);
      const template = await getTemplate(input.templateId);
      if (folderOf(template.name) !== 'a-envoyer') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Seuls les brouillons « À envoyer » se suppriment.',
        });
      }
      await resendCall(() => resend.templates.remove(template.id));
      return { id: template.id };
    }),
  ),

  /** One edition, as the editor shows it: subject, fields to write, data blocks. */
  edition: adminProcedure
    .input(emailTemplateSchema)
    .query(({ ctx, input }) =>
      viaResend(async () => describeEdition(ctx.db, await getTemplate(input.templateId))),
    ),

  /** HTML of the edition as it would be sent with the editor's current values. */
  previewEdition: adminProcedure.input(editionDraftSchema).mutation(({ ctx, input }) =>
    viaResend(async () => {
      const { html, subject } = await renderDraft(ctx.db, input);
      return { html: withSampleContact(html), subject };
    }),
  ),

  /** Saves the texts and data on Resend (published right away). */
  saveEdition: adminProcedure.input(editionDraftSchema).mutation(({ ctx, input }) =>
    viaResend(async () => {
      await saveDraft(ctx.db, input);
      return describeEdition(ctx.db, await getTemplate(input.templateId));
    }),
  ),

  /**
   * Saves, then sends the edition to the signed-in admin only. Their own vote and unsubscribe
   * links work; the referral block shows sample values.
   */
  testEdition: adminProcedure.input(editionDraftSchema).mutation(({ ctx, input }) =>
    viaResend(async () => {
      const { html, subject } = await saveDraft(ctx.db, input);
      const props = contactProperties(ctx.user.email, null);
      const personal = withSampleContact(
        html
          .replaceAll('{{{contact.vote_token}}}', props.vote_token)
          .replaceAll('{{{contact.unsubscribe_url}}}', props.unsubscribe_url),
      );
      await resendCall(() =>
        resend.emails.send({
          from: FROM_MARKETING,
          replyTo: REPLY_TO,
          to: ctx.user.email,
          subject: `[Test] ${subject}`,
          html: personal,
        }),
      );
      return { to: ctx.user.email };
    }),
  ),

  /** Saves, then sends the edition to every subscriber of the waitlist. */
  sendEdition: adminProcedure.input(sendEditionSchema).mutation(({ ctx, input }) =>
    viaResend(async () => {
      const broadcast = await prepareBroadcast(ctx.db, input);
      return sendWaitlistBroadcast(ctx.db, broadcast.id);
    }),
  ),

  /**
   * Saves, then schedules the edition for every subscriber. What goes out is the e-mail as it is
   * now (texts, Top 5, results): the edition is locked until it is sent or cancelled
   * (`admin.email.cancelBroadcast`).
   */
  scheduleEdition: adminProcedure.input(scheduleEditionSchema).mutation(({ ctx, input }) =>
    viaResend(async () => {
      const date = new Date(input.scheduledAt);
      // Checked first, so a wrong date does not leave a draft broadcast behind.
      const issue = scheduleIssue(date);
      if (issue) throw new TRPCError({ code: 'BAD_REQUEST', message: issue });
      const broadcast = await prepareBroadcast(ctx.db, input);
      await sendWaitlistBroadcast(ctx.db, broadcast.id, date);
      return { scheduledAt: date.toISOString() };
    }),
  ),
});
