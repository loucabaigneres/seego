import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { trpc, type RouterInputs } from '@/lib/trpc';

import { saveErrorMessage } from '../lib/errors';
import { resizeDays } from '../lib/itinerary';
import { makeCover } from '../lib/media';

type SaveInput = Omit<RouterInputs['creatorTrip']['saveDraft'], 'tripId'>;

/** A creator trip draft: its saved fields, and its ready media (the first is the cover). */
export function useCreatorTripDraft(tripId: string) {
  const queryClient = useQueryClient();
  const queryOptions = trpc.creatorTrip.get.queryOptions({ tripId });
  const query = useQuery(queryOptions);
  const refresh = () => queryClient.invalidateQueries(trpc.creatorTrip.get.queryFilter({ tripId }));

  const remove = useMutation(trpc.creatorTrip.media.remove.mutationOptions({ onSettled: refresh }));
  // On error the refresh puts the saved order back.
  const reorder = useMutation(
    trpc.creatorTrip.media.reorder.mutationOptions({ onSettled: refresh }),
  );

  const saving = useMutation(
    trpc.creatorTrip.saveDraft.mutationOptions({
      onSuccess: (_, { infos, draftStep }) => {
        // At once in the cache: the wizard starts from it when reopened.
        queryClient.setQueryData(queryOptions.queryKey, (old) =>
          old
            ? {
                ...old,
                ...infos,
                draftStep,
                days: resizeDays(old.days, infos?.durationDays ?? old.durationDays),
              }
            : old,
        );
        void refresh();
        void queryClient.invalidateQueries(trpc.creatorTrip.listDrafts.queryFilter());
      },
    }),
  );

  const media = query.data?.media ?? [];
  const ids = media.map((m) => m.id);

  /** Shows the new order at once (the grid already moved), then saves it. */
  const setOrder = (next: string[]) => {
    if (next.join() === ids.join()) return;
    queryClient.setQueryData(queryOptions.queryKey, (old) =>
      old
        ? {
            ...old,
            media: next.flatMap((id, index) => {
              const item = old.media.find((m) => m.id === id);
              return item ? [{ ...item, isCover: index === 0 }] : [];
            }),
          }
        : old,
    );
    reorder.mutate({ tripId, mediaIds: next });
  };

  return {
    query,
    media,
    refresh,
    removeMedia: (mediaId: string) => remove.mutate({ mediaId }),
    makeCover: (mediaId: string) => setOrder(makeCover(ids, mediaId)),
    setOrder,
    save: (input: SaveInput, onSuccess: () => void) =>
      saving.mutate({ tripId, ...input }, { onSuccess }),
    isSaving: saving.isPending,
    saveError: saving.error
      ? saveErrorMessage(saving.error, 'Impossible d’enregistrer ton brouillon.')
      : null,
    error:
      (remove.error ?? reorder.error) ? 'Impossible d’enregistrer ce changement. Réessaie.' : null,
  };
}

export type CreatorTripDraft = ReturnType<typeof useCreatorTripDraft>;
