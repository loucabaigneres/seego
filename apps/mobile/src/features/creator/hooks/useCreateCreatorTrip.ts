import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { trpc } from '@/lib/trpc';

/** Creates an empty draft, then opens the publishing wizard on it. */
export function useCreateCreatorTrip() {
  const queryClient = useQueryClient();
  const mutation = useMutation(
    trpc.creatorTrip.createDraft.mutationOptions({
      onSuccess: ({ id }) => {
        void queryClient.invalidateQueries(trpc.creatorTrip.listDrafts.queryFilter());
        router.push({ pathname: '/creator/trip/[tripId]', params: { tripId: id } });
      },
    }),
  );

  return {
    create: () => mutation.mutate(),
    isPending: mutation.isPending,
    error: mutation.error ? 'Impossible de créer le voyage. Réessaie dans un instant.' : null,
  };
}
