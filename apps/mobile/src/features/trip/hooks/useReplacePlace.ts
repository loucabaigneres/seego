import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { matchesSearch } from '@/domain/search';
import { track } from '@/lib/analytics';
import { trpc, type RouterInputs, type RouterOutputs } from '@/lib/trpc';

import type { TripActivity, TripDay } from './useTrip';

export type ReplacementCandidate = RouterOutputs['discovery']['getReplacementCandidates'][number];

/** `catalog`: Seego's places; `mine`: the places the user imported from an inspiration. */
export type CandidateSource = 'catalog' | 'mine';

/** What a place can be added as: the hotel is shared by the whole stay. */
export type AddCategory = RouterInputs['discovery']['getAddCandidates']['category'];

/**
 * What the sheet is open for: replacing a planned place (`step` is its number in its day, as in
 * the timeline), or adding one at the end of a day.
 */
export type PlaceTarget =
  { kind: 'replace'; place: TripActivity; step: number } | { kind: 'add'; day: TripDay };

/** The place sheet: candidates to replace a planned place or to add to a day, one picked, then confirmed. */
export function useReplacePlace(tripId: string) {
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<PlaceTarget | null>(null);
  const [category, setCategory] = useState<AddCategory>('activité');
  const [source, setSource] = useState<CandidateSource>('catalog');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const replacing = target?.kind === 'replace' ? target : null;
  const adding = target?.kind === 'add' ? target : null;

  const replaceCandidates = useQuery({
    ...trpc.discovery.getReplacementCandidates.queryOptions({
      tripId,
      activityId: replacing?.place.id ?? '',
    }),
    enabled: replacing !== null,
  });
  const addCandidates = useQuery({
    ...trpc.discovery.getAddCandidates.queryOptions({
      tripId,
      dayId: adding?.day.id ?? '',
      category,
    }),
    enabled: adding !== null,
  });
  const candidates = adding ? addCandidates : replaceCandidates;

  const onSuccess = async () => {
    queryClient.invalidateQueries({ queryKey: trpc.user.getTrips.queryKey() });
    await queryClient.invalidateQueries({
      queryKey: trpc.discovery.getTrip.queryKey({ tripId }),
    });
    setTarget(null);
  };
  const replaceMutation = useMutation(
    trpc.discovery.replaceActivity.mutationOptions({
      onSuccess: () => {
        track('activity_replaced');
        return onSuccess();
      },
    }),
  );
  const addMutation = useMutation(
    trpc.discovery.addActivity.mutationOptions({
      onSuccess: () => {
        track('activity_added');
        return onSuccess();
      },
    }),
  );
  const mutation = adding ? addMutation : replaceMutation;

  /** The candidates of the selected source matching the search, best first. */
  const shown = candidates.data?.filter(
    (c) => c.imported === (source === 'mine') && matchesSearch(query, [c.title]),
  );
  // Derived from the shown list: a pick hidden by the search can't be confirmed.
  const selected = shown?.find((c) => c.id === selectedId) ?? null;

  const open = (next: PlaceTarget) => {
    replaceMutation.reset();
    addMutation.reset();
    setSource('catalog');
    setQuery('');
    setSelectedId(null);
    setTarget(next);
  };

  return {
    target,
    /** Opens the sheet to replace the place at that step of its day. */
    open: (activity: TripActivity, step: number) =>
      open({ kind: 'replace', place: activity, step }),
    /** Opens the sheet to add a place at the end of `day`. */
    openAdd: (day: TripDay) => {
      setCategory('activité');
      open({ kind: 'add', day });
    },
    close: () => {
      if (!mutation.isPending) setTarget(null);
    },
    /** Adding only: activities or restaurants. */
    category,
    setCategory: (next: AddCategory) => {
      if (mutation.isPending) return;
      setCategory(next);
      setSelectedId(null);
    },
    source,
    setSource: (next: CandidateSource) => {
      if (mutation.isPending) return;
      setSource(next);
      setSelectedId(null);
    },
    /** Filters both sources by name. */
    query,
    setQuery: (next: string) => {
      if (!mutation.isPending) setQuery(next);
    },
    candidates: {
      data: shown,
      isLoading: candidates.isPending,
      isError: candidates.isError,
      retry: () => candidates.refetch(),
    },
    selected,
    select: setSelectedId,
    confirm: () => {
      if (!selected) return;
      if (replacing) {
        replaceMutation.mutate({
          tripId,
          activityId: replacing.place.id,
          discoveryContentId: selected.id,
        });
      } else if (adding) {
        addMutation.mutate({ tripId, dayId: adding.day.id, discoveryContentId: selected.id });
      }
    },
    isSaving: mutation.isPending,
    errorMessage: mutation.isError
      ? mutation.error.message ||
        (adding ? 'Impossible d’ajouter ce lieu.' : 'Impossible de remplacer ce lieu.')
      : null,
  };
}

export type ReplacePlace = ReturnType<typeof useReplacePlace>;
