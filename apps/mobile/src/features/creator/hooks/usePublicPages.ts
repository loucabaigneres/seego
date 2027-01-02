import { useQuery } from '@tanstack/react-query';

import { trpc } from '@/lib/trpc';

/** Unpublished, deleted, or a mistyped link: trying again would not help. */
const isGone = (error: { data?: { code: string } | null } | null) =>
  error?.data?.code === 'NOT_FOUND' || error?.data?.code === 'BAD_REQUEST';

export function useCreatorProfile(handle: string) {
  const query = useQuery(trpc.creators.profile.queryOptions({ handle }));
  return { ...pick(query), profile: query.data };
}

export function usePublicTrip(tripId: string) {
  const query = useQuery(trpc.creators.trip.queryOptions({ tripId }));
  return { ...pick(query), trip: query.data };
}

const pick = (query: {
  isError: boolean;
  error: Parameters<typeof isGone>[0];
  refetch: () => unknown;
}) => ({
  isError: query.isError,
  isGone: isGone(query.error),
  retry: () => void query.refetch(),
});
