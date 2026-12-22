import { useQuery, useQueryClient } from '@tanstack/react-query';

import { STORAGE_KEYS, storage } from '@/lib/storage';
import { trpc } from '@/lib/trpc';

const DISMISSED_KEY = ['dismissedUpdate'];

/** Whether to suggest an update. Once closed, the suggestion only comes back for a newer version. */
export function useUpdateSuggestion() {
  const queryClient = useQueryClient();
  // Asked once per launch (see `_layout`). While loading or on error there is just nothing to suggest.
  const { data } = useQuery(trpc.checkAppVersion.queryOptions(undefined, { staleTime: Infinity }));
  const recommended = data?.recommendedVersion;
  // `undefined` until read from storage, so that a closed banner never flashes at launch.
  const { data: dismissed } = useQuery({
    queryKey: DISMISSED_KEY,
    queryFn: async () => (await storage.get(STORAGE_KEYS.dismissedUpdate)) ?? '',
    staleTime: Infinity,
  });

  return {
    isSuggested: !!recommended && dismissed !== undefined && dismissed !== recommended,
    dismiss: () => {
      if (!recommended) return;
      queryClient.setQueryData(DISMISSED_KEY, recommended);
      // If the write fails, the banner simply comes back at the next launch.
      storage.set(STORAGE_KEYS.dismissedUpdate, recommended).catch(() => undefined);
    },
  };
}
