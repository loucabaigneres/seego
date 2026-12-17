import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { track } from '@/lib/analytics';
import { trpc } from '@/lib/trpc';

import { likeCount, type Swipe } from '../lib/deck';
import { bestDestination } from '../lib/recommendation';

/** Event properties: how many places were liked and skipped. */
function swipeCounts(swipes: Swipe[]) {
  const likes = likeCount(swipes);
  return { likes, skips: swipes.length - likes };
}

/** The destination computed from the swipes, and the trip created from it. */
export function useDestinationResult(tripId: string, swipes: Swipe[]) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);

  // The swipes are part of the key: reopening after more swipes computes again.
  const recommendation = useQuery({
    ...trpc.discovery.recommendation.queryOptions({ swipes, topN: 3 }),
    enabled: isOpen,
  });

  const saveTrip = useMutation(
    trpc.discovery.saveTrip.mutationOptions({
      onSuccess: (data) => {
        track('discovery_trip_saved', swipeCounts(swipes));
        queryClient.invalidateQueries({ queryKey: trpc.user.getTrips.queryKey() });
        router.push({ pathname: '/trip/configure', params: { tripId: data.tripId } });
      },
    }),
  );

  const show = (trigger: 'goal' | 'manual', current: Swipe[]) => {
    track('discovery_result_viewed', { ...swipeCounts(current), trigger });
    setIsOpen(true);
  };

  return {
    isOpen,
    /** Opened by the user, from the header or the end of the deck. */
    open: () => show('manual', swipes),
    /** Opened by the last like needed, which `swipes` does not hold yet. */
    openOnGoal: (current: Swipe[]) => show('goal', current),
    close: () => setIsOpen(false),
    destination: bestDestination(recommendation.data),
    confidence: recommendation.data?.confidence ?? 0,
    isLoading: recommendation.isPending,
    hasFailed: recommendation.isError,
    retry: () => recommendation.refetch(),
    save: () => saveTrip.mutate({ tripId, swipes }),
    isSaving: saveTrip.isPending,
    saveFailed: saveTrip.isError,
    reset: () => {
      setIsOpen(false);
      saveTrip.reset();
    },
  };
}
