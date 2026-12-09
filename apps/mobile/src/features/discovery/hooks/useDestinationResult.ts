import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { trpc } from '@/lib/trpc';

import { proposedDestinations } from '../lib/recommendation';

/** The 3 destinations proposed by the session, the one picked, and the trip created from it. */
export function useDestinationResult(sessionId: string) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedCityId, setSelectedCityId] = useState<number | null>(null);

  const query = useQuery({
    ...trpc.discovery.result.queryOptions({ sessionId }),
    enabled: isOpen,
  });
  const destinations = proposedDestinations(query.data);
  // The first city is selected until the user picks another one.
  const selected =
    destinations.find((destination) => destination.cityId === selectedCityId) ??
    destinations.at(0) ??
    null;

  const save = useMutation(
    trpc.discovery.saveDestination.mutationOptions({
      onSuccess: (data) => {
        queryClient.invalidateQueries({ queryKey: trpc.user.getTrips.queryKey() });
        router.push({ pathname: '/trip/configure', params: { tripId: data.tripId } });
      },
    }),
  );

  return {
    isOpen,
    open: () => {
      // Fresh result for the swipes made since the last opening.
      queryClient.invalidateQueries({ queryKey: trpc.discovery.result.queryKey({ sessionId }) });
      setSelectedCityId(null);
      setIsOpen(true);
    },
    close: () => setIsOpen(false),
    result: query.data,
    destinations,
    selected,
    select: setSelectedCityId,
    isLoading: query.isPending,
    hasFailed: query.isError,
    retry: () => query.refetch(),
    save: () => {
      if (selected) save.mutate({ sessionId, cityId: selected.cityId });
    },
    isSaving: save.isPending,
    saveFailed: save.isError,
  };
}
