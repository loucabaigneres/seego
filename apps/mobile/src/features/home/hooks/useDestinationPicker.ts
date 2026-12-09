import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { useGuestId } from '@/lib/guest-id';
import { trpc } from '@/lib/trpc';

/**
 * "J'ai une destination en tête": a country, and a city of it if the user knows. Creates an empty
 * trip, then opens the swipe on that country or city only.
 */
export function useDestinationPicker() {
  const guestId = useGuestId();
  const [country, setCountry] = useState<string | null>(null);
  const [cityId, setCityId] = useState<number | null>(null);

  const destinations = useQuery(trpc.discovery.destinations.queryOptions());
  const countries = destinations.data ?? [];
  const cities = countries.find((entry) => entry.country === country)?.cities ?? [];

  const startTrip = useMutation(
    trpc.onboarding.startDirectTrip.mutationOptions({
      onSuccess: ({ tripId }) => {
        router.push({
          pathname: '/discovery',
          params: {
            tripId,
            ...(country ? { country } : {}),
            ...(cityId !== null ? { cityId: String(cityId) } : {}),
          },
        });
      },
    }),
  );

  return {
    countries,
    cities,
    country,
    cityId,
    selectCountry: (next: string) => {
      setCountry(next);
      // The city belonged to the previous country.
      setCityId(null);
    },
    selectCity: setCityId,
    isLoading: destinations.isPending,
    hasFailed: destinations.isError,
    retry: () => destinations.refetch(),
    start: () => {
      if (guestId && country) startTrip.mutate({ guestId });
    },
    canStart: !!guestId && !!country,
    isStarting: startTrip.isPending,
    startFailed: startTrip.isError,
  };
}
