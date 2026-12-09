import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { trpc } from '@/lib/trpc';

/** Sends the application, then refreshes the creator status and goes back to the profile. */
export function useApplyCreator() {
  const queryClient = useQueryClient();
  const mutation = useMutation(
    trpc.creator.submitApplication.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(trpc.creator.myApplication.queryFilter());
        if (router.canGoBack()) router.back();
        else router.replace('/profile');
      },
    }),
  );

  return {
    submit: mutation.mutate,
    isPending: mutation.isPending,
    // The API's message is already in French (handle taken, pending application...).
    error: mutation.error
      ? mutation.error.message || 'Impossible d’envoyer ta candidature. Réessaie dans un instant.'
      : null,
  };
}
