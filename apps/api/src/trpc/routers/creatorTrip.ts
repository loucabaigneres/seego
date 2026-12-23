import { creatorTrip, creatorTripMedia } from '@seego/database';
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, isNull, max, sql } from 'drizzle-orm';
import { mediaRefusal } from '../../lib/creatorMedia.js';
import { deleteObject, headObject, mediaUrl, presignPut } from '../../lib/storage.js';
import type { Context } from '../context.js';
import { createTRPCRouter, creatorProcedure, rateLimited } from '../init.js';
import {
  mediaIdSchema,
  reorderMediaSchema,
  requestUploadSchema,
  saveDraftSchema,
  tripIdSchema,
} from '../schemas/creatorTrip.js';

type Db = Context['db'];
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const notFound = (message: string): never => {
  throw new TRPCError({ code: 'NOT_FOUND', message });
};
const badRequest = (message: string): never => {
  throw new TRPCError({ code: 'BAD_REQUEST', message });
};

const TRIP_NOT_FOUND = 'Voyage introuvable.';
const MEDIA_NOT_FOUND = 'Média introuvable.';

/**
 * The caller's live trip, locked until the transaction ends: media writes of one trip run one
 * after the other, so the quota and the single cover hold.
 */
async function lockOwnTrip(tx: Tx, userId: string, tripId: string) {
  const [trip] = await tx
    .select({ id: creatorTrip.id })
    .from(creatorTrip)
    .where(
      and(
        eq(creatorTrip.id, tripId),
        eq(creatorTrip.creatorId, userId),
        isNull(creatorTrip.deletedAt),
      ),
    )
    .for('update');
  return trip ?? notFound(TRIP_NOT_FOUND);
}

/** A media of one of the caller's live trips. */
async function findOwnMedia(db: Db, userId: string, mediaId: string) {
  const [media] = await db
    .select({
      id: creatorTripMedia.id,
      tripId: creatorTripMedia.tripId,
      objectKey: creatorTripMedia.objectKey,
      thumbnailKey: creatorTripMedia.thumbnailKey,
      sizeBytes: creatorTripMedia.sizeBytes,
      status: creatorTripMedia.status,
      isCover: creatorTripMedia.isCover,
    })
    .from(creatorTripMedia)
    .innerJoin(creatorTrip, eq(creatorTrip.id, creatorTripMedia.tripId))
    .where(
      and(
        eq(creatorTripMedia.id, mediaId),
        eq(creatorTrip.creatorId, userId),
        isNull(creatorTrip.deletedAt),
      ),
    )
    .limit(1);
  return media ?? notFound(MEDIA_NOT_FOUND);
}

/** `creatorTrip.*`: a creator's trip drafts and their photos and videos. */
export const creatorTripRouter = createTRPCRouter({
  createDraft: creatorProcedure
    .use(rateLimited('creatorTripDraft', 10))
    .mutation(async ({ ctx }) => {
      const [trip] = await ctx.db
        .insert(creatorTrip)
        .values({ creatorId: ctx.user.id })
        .returning({ id: creatorTrip.id });
      return { id: trip.id };
    }),

  /** The creator's unfinished trips, the last saved first. */
  listDrafts: creatorProcedure.query(({ ctx }) =>
    ctx.db
      .select({
        id: creatorTrip.id,
        title: creatorTrip.title,
        durationDays: creatorTrip.durationDays,
        draftStep: creatorTrip.draftStep,
      })
      .from(creatorTrip)
      .where(
        and(
          eq(creatorTrip.creatorId, ctx.user.id),
          eq(creatorTrip.status, 'draft'),
          isNull(creatorTrip.deletedAt),
        ),
      )
      .orderBy(desc(creatorTrip.updatedAt)),
  ),

  /** Saves the wizard: the screen to resume on and, from « 2 · Infos », its fields. */
  saveDraft: creatorProcedure
    .use(rateLimited('creatorTripSave', 60))
    .input(saveDraftSchema)
    .mutation(async ({ ctx, input }) => {
      const [saved] = await ctx.db
        .update(creatorTrip)
        .set({ ...input.infos, draftStep: input.draftStep, updatedAt: new Date() })
        .where(
          and(
            eq(creatorTrip.id, input.tripId),
            eq(creatorTrip.creatorId, ctx.user.id),
            eq(creatorTrip.status, 'draft'),
            isNull(creatorTrip.deletedAt),
          ),
        )
        .returning({ id: creatorTrip.id });
      return saved ?? notFound(TRIP_NOT_FOUND);
    }),

  get: creatorProcedure.input(tripIdSchema).query(async ({ ctx, input }) => {
    const [trip] = await ctx.db
      .select({
        id: creatorTrip.id,
        title: creatorTrip.title,
        status: creatorTrip.status,
        draftStep: creatorTrip.draftStep,
        country: creatorTrip.country,
        region: creatorTrip.region,
        durationDays: creatorTrip.durationDays,
        budgetPerPersonCents: creatorTrip.budgetPerPersonCents,
        bestPeriod: creatorTrip.bestPeriod,
        transports: creatorTrip.transports,
        features: creatorTrip.features,
        featuresNote: creatorTrip.featuresNote,
        shortDescription: creatorTrip.shortDescription,
      })
      .from(creatorTrip)
      .where(
        and(
          eq(creatorTrip.id, input.tripId),
          eq(creatorTrip.creatorId, ctx.user.id),
          isNull(creatorTrip.deletedAt),
        ),
      )
      .limit(1);
    if (!trip) return notFound(TRIP_NOT_FOUND);

    const media = await ctx.db
      .select({
        id: creatorTripMedia.id,
        type: creatorTripMedia.type,
        objectKey: creatorTripMedia.objectKey,
        thumbnailKey: creatorTripMedia.thumbnailKey,
        isCover: creatorTripMedia.isCover,
        durationMs: creatorTripMedia.durationMs,
        width: creatorTripMedia.width,
        height: creatorTripMedia.height,
      })
      .from(creatorTripMedia)
      .where(and(eq(creatorTripMedia.tripId, trip.id), eq(creatorTripMedia.status, 'ready')))
      .orderBy(asc(creatorTripMedia.position));

    return {
      ...trip,
      media: media.map(({ objectKey, thumbnailKey, ...m }) => ({
        ...m,
        url: mediaUrl(objectKey),
        thumbnailUrl: thumbnailKey ? mediaUrl(thumbnailKey) : null,
      })),
    };
  }),

  media: createTRPCRouter({
    /** Checks the file and the trip's quota, then signs the PUT(s) the phone sends to the bucket. */
    requestUpload: creatorProcedure
      .use(rateLimited('creatorMediaUpload', 60))
      .input(requestUploadSchema)
      .mutation(async ({ ctx, input }) => {
        const userId = ctx.user.id;
        // Validates type and size first; signing is local, nothing is sent yet.
        const upload = await presignPut(userId, input.mime, input.size);
        const thumbnail =
          input.type === 'video' && input.thumbnailSize !== undefined
            ? await presignPut(userId, 'image/jpeg', input.thumbnailSize)
            : null;

        const mediaId = await ctx.db.transaction(async (tx) => {
          await lockOwnTrip(tx, userId, input.tripId);
          const [existing] = await tx
            .select({
              total: count(),
              videos: count(sql`case when ${creatorTripMedia.type} = 'video' then 1 end`),
            })
            .from(creatorTripMedia)
            .where(eq(creatorTripMedia.tripId, input.tripId));
          const refusal = mediaRefusal(input, existing);
          if (refusal) return badRequest(refusal);

          const [row] = await tx
            .insert(creatorTripMedia)
            .values({
              tripId: input.tripId,
              objectKey: upload.key,
              thumbnailKey: thumbnail?.key,
              type: input.type,
              durationMs: input.durationMs,
              width: input.width,
              height: input.height,
              sizeBytes: input.size,
            })
            .returning({ id: creatorTripMedia.id });
          return row.id;
        });

        return {
          mediaId,
          uploadUrl: upload.uploadUrl,
          thumbnailUploadUrl: thumbnail?.uploadUrl ?? null,
        };
      }),

    /** Marks an upload ready once the bucket holds it, last in the grid (cover if first). */
    confirm: creatorProcedure.input(mediaIdSchema).mutation(async ({ ctx, input }) => {
      const media = await findOwnMedia(ctx.db, ctx.user.id, input.mediaId);
      if (media.status === 'ready') return { id: media.id };

      const [size, thumbnailSize] = await Promise.all([
        headObject(media.objectKey),
        media.thumbnailKey ? headObject(media.thumbnailKey) : 0,
      ]);
      if (size === null || size !== media.sizeBytes || thumbnailSize === null)
        return badRequest('Le fichier n’a pas été reçu en entier. Réessaie l’envoi.');

      await ctx.db.transaction(async (tx) => {
        await lockOwnTrip(tx, ctx.user.id, media.tripId);
        const [ready] = await tx
          .select({
            lastPosition: max(creatorTripMedia.position),
            covers: count(sql`case when ${creatorTripMedia.isCover} then 1 end`),
          })
          .from(creatorTripMedia)
          .where(
            and(eq(creatorTripMedia.tripId, media.tripId), eq(creatorTripMedia.status, 'ready')),
          );
        await tx
          .update(creatorTripMedia)
          .set({
            status: 'ready',
            position: (ready.lastPosition ?? -1) + 1,
            isCover: ready.covers === 0,
          })
          .where(eq(creatorTripMedia.id, media.id));
      });
      return { id: media.id };
    }),

    /** Deletes the row, then its files; the next media becomes the cover if needed. */
    remove: creatorProcedure.input(mediaIdSchema).mutation(async ({ ctx, input }) => {
      const media = await findOwnMedia(ctx.db, ctx.user.id, input.mediaId);

      await ctx.db.transaction(async (tx) => {
        await lockOwnTrip(tx, ctx.user.id, media.tripId);
        await tx.delete(creatorTripMedia).where(eq(creatorTripMedia.id, media.id));
        if (!media.isCover) return;
        const [next] = await tx
          .select({ id: creatorTripMedia.id })
          .from(creatorTripMedia)
          .where(
            and(eq(creatorTripMedia.tripId, media.tripId), eq(creatorTripMedia.status, 'ready')),
          )
          .orderBy(asc(creatorTripMedia.position))
          .limit(1);
        if (next)
          await tx
            .update(creatorTripMedia)
            .set({ isCover: true })
            .where(eq(creatorTripMedia.id, next.id));
      });

      // The row is gone either way; a file left behind is only wasted space.
      const keys = [media.objectKey, media.thumbnailKey].filter((key) => key !== null);
      await Promise.all(keys.map(deleteObject)).catch((err: unknown) =>
        console.error('[creatorTrip.media.remove] object deletion failed:', err),
      );
      return { id: media.id };
    }),

    /** New order of every ready media of the trip; the first one becomes the cover. */
    reorder: creatorProcedure.input(reorderMediaSchema).mutation(async ({ ctx, input }) => {
      await ctx.db.transaction(async (tx) => {
        await lockOwnTrip(tx, ctx.user.id, input.tripId);
        const ready = await tx
          .select({ id: creatorTripMedia.id })
          .from(creatorTripMedia)
          .where(
            and(eq(creatorTripMedia.tripId, input.tripId), eq(creatorTripMedia.status, 'ready')),
          );
        const wanted = new Set(input.mediaIds);
        if (wanted.size !== input.mediaIds.length || !sameIds(wanted, ready))
          return badRequest('Les médias ont changé entre-temps. Recharge la page.');

        // Clear the cover first: the one-cover unique index is checked row by row.
        await tx
          .update(creatorTripMedia)
          .set({ isCover: false })
          .where(eq(creatorTripMedia.tripId, input.tripId));
        for (const [position, id] of input.mediaIds.entries()) {
          await tx
            .update(creatorTripMedia)
            .set({ position, isCover: position === 0 })
            .where(eq(creatorTripMedia.id, id));
        }
      });
      return { ok: true };
    }),
  }),
});

function sameIds(wanted: Set<string>, rows: { id: string }[]) {
  return rows.length === wanted.size && rows.every((row) => wanted.has(row.id));
}
