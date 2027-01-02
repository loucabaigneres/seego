import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { trpc, type RouterInputs } from '@/lib/trpc';

export type FeedSort = RouterInputs['creators']['feed']['sort'];

/** Home of the Creators tab: the most liked creators, and the published trips page by page. */
export function useCreatorsFeed() {
  const [sort, setSort] = useState<FeedSort>('likes');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const top = useQuery(trpc.creators.top.queryOptions());
  const feed = useInfiniteQuery(
    trpc.creators.feed.infiniteQueryOptions(
      { sort },
      { getNextPageParam: (page) => page.nextCursor },
    ),
  );

  // A trip liked between two pages may come twice.
  const trips = [
    ...new Map(
      feed.data?.pages.flatMap((page) => page.trips).map((trip) => [trip.id, trip]),
    ).values(),
  ];

  return {
    sort,
    setSort,
    trips,
    creators: top.data ?? [],
    isLoading: feed.isPending,
    /** Nothing to show; a failed refresh keeps the list. */
    hasFailed: feed.isError && !feed.data,
    hasMoreFailed: feed.isFetchNextPageError,
    isLoadingMore: feed.isFetchingNextPage,
    retry: () => void Promise.all([feed.refetch(), top.refetch()]),
    loadMore: () => {
      if (feed.hasNextPage && !feed.isFetching) void feed.fetchNextPage();
    },
    isRefreshing,
    refresh: async () => {
      setIsRefreshing(true);
      await Promise.all([feed.refetch(), top.refetch()]);
      setIsRefreshing(false);
    },
  };
}
