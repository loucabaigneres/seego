import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { trpc } from '@/lib/trpc';

/** Pull-to-refresh: refetches what the profile shows (account, trips, group trips, inspirations, creator status). */
export function useProfileRefresh() {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        queryClient.refetchQueries({ queryKey: trpc.user.pathKey(), type: 'active' }),
        queryClient.refetchQueries({ queryKey: trpc.group.pathKey(), type: 'active' }),
        queryClient.refetchQueries({ queryKey: trpc.inspiration.pathKey(), type: 'active' }),
        queryClient.refetchQueries({ queryKey: trpc.creator.pathKey(), type: 'active' }),
      ]);
    } finally {
      setIsRefreshing(false);
    }
  };

  return { isRefreshing, refresh };
}
