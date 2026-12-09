import { useQuery } from '@tanstack/react-query';

import { trpc } from '@/lib/trpc';

export type CreatorStatus = 'loading' | 'error' | 'none' | 'pending' | 'rejected' | 'creator';

/**
 * Creator status from the API rather than `session.user.role`: the cached session keeps the
 * old role after an admin's decision, the query reflects it on the next refresh.
 */
export function useCreatorStatus({ enabled = true }: { enabled?: boolean } = {}) {
  const query = useQuery({ ...trpc.creator.myApplication.queryOptions(), enabled });
  const data = query.data;

  let status: CreatorStatus = 'loading';
  if (query.isError) status = 'error';
  else if (data) {
    if (data.isCreator) status = 'creator';
    else if (data.application?.status === 'pending') status = 'pending';
    else if (data.application?.status === 'rejected') status = 'rejected';
    else status = 'none';
  }

  return { status, data, retry: () => query.refetch() };
}
