import { creatorTrip } from '@seego/database';
import { TRPCError } from '@trpc/server';
import { and, eq, isNull } from 'drizzle-orm';
import type { Context } from '../context.js';

export type Db = Context['db'];
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export const notFound = (message: string): never => {
  throw new TRPCError({ code: 'NOT_FOUND', message });
};
export const badRequest = (message: string): never => {
  throw new TRPCError({ code: 'BAD_REQUEST', message });
};

export const TRIP_NOT_FOUND = 'Voyage introuvable.';

/**
 * The caller's live trip, locked until the transaction ends: writes of one trip run one after
 * the other, so the quotas, the single cover and the order of the stops hold.
 */
export async function lockOwnTrip(tx: Tx, userId: string, tripId: string) {
  const [trip] = await tx
    .select({
      id: creatorTrip.id,
      status: creatorTrip.status,
      durationDays: creatorTrip.durationDays,
    })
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

/** Same, for a trip that is still a draft: the only one the wizard may write. */
export async function lockOwnDraft(tx: Tx, userId: string, tripId: string) {
  const trip = await lockOwnTrip(tx, userId, tripId);
  return trip.status === 'draft' ? trip : notFound(TRIP_NOT_FOUND);
}
