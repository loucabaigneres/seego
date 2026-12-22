import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { trpc } from '@/lib/trpc';

import { makeCover } from '../lib/media';

/** A creator trip draft and its ready media: removal and ordering (the first is the cover). */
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
    error:
      (remove.error ?? reorder.error) ? 'Impossible d’enregistrer ce changement. Réessaie.' : null,
  };
}
