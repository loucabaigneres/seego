import { useQuery } from '@tanstack/react-query';

import { trpc } from '@/lib/trpc';

/** The creator's unfinished trips, the last saved first. */
export function useCreatorDrafts() {
  return useQuery(trpc.creatorTrip.listDrafts.queryOptions());
}
