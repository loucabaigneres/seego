import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { colors } from '@seego/ui';
import { EmptyState, ErrorState, Notice, Skeleton, Text } from '@/ui';
import { LinkSimpleIcon, MagnifyingGlassIcon } from '@/ui/icons';

import { useDeleteInspiration } from '../hooks/useDeleteInspiration';
import { useMyInspirations } from '../hooks/useMyInspirations';
import { cityOptions, filterInspirations, hasActiveFilter, NO_FILTERS } from '../lib/filters';
import { AddToTripSheet, type AddToTripSheetProps } from './AddToTripSheet';
import { InspirationCard } from './InspirationCard';
import { InspirationFilterBar } from './InspirationFilterBar';
import { InspirationFilterSheet } from './InspirationFilterSheet';

/** No inspiration yet: what importing does; the whole card opens the import. */
function NoInspirations() {
  return (
    <Pressable
      role="button"
      onPress={() => router.push('/inspiration/import')}
      className="flex-row items-center gap-3.5 rounded-card bg-surface p-4 active:opacity-80"
    >
      <View className="size-10 items-center justify-center rounded-xl bg-background">
        <LinkSimpleIcon size={20} color={colors.brand} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text variant="label" className="text-[15px] leading-5">
          Pas encore d’inspiration
        </Text>
        <Text variant="caption">
          Colle le lien d’un TikTok ou d’un Reel, on repère les lieux pour toi.
        </Text>
      </View>
    </Pressable>
  );
}

/** The user's imported inspirations with their loading, empty and error states. */
export function InspirationList() {
  const { inspirations, isLoading, hasFailed, retry } = useMyInspirations();
  const deletion = useDeleteInspiration();
  const [adding, setAdding] = useState<AddToTripSheetProps['inspiration']>(null);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const shown = filterInspirations(inspirations, filters);

  if (isLoading) {
    return (
      <View className="gap-3" aria-busy>
        <Skeleton className="h-32 rounded-card" />
        <Skeleton className="h-32 rounded-card" />
      </View>
    );
  }

  if (hasFailed) {
    return (
      <ErrorState
        className="flex-none"
        title="Inspirations indisponibles"
        message="Impossible de charger tes inspirations. Vérifie ta connexion, puis on réessaie."
        onRetry={retry}
      />
    );
  }

  if (inspirations.length === 0) {
    return <NoInspirations />;
  }

  return (
    <View className="gap-3">
      <InspirationFilterBar
        filters={filters}
        onChange={setFilters}
        onOpenFilters={() => setIsFilterSheetOpen(true)}
      />
      {deletion.failed && (
        <Notice message="Impossible de supprimer cette inspiration pour le moment. Réessaie." />
      )}
      {shown.length === 0 && hasActiveFilter(filters) && (
        <EmptyState
          className="flex-none py-8"
          icon={MagnifyingGlassIcon}
          title="Aucune inspiration trouvée"
          description="Essaie un autre mot ou retire un filtre."
          action={{ label: 'Effacer les filtres', onPress: () => setFilters(NO_FILTERS) }}
        />
      )}
      {shown.map((inspiration) => (
        <InspirationCard
          key={inspiration.id}
          inspiration={inspiration}
          onDelete={() => deletion.remove(inspiration.id)}
          isDeleting={deletion.deletingId === inspiration.id}
          onAddToTrip={() => setAdding(inspiration)}
        />
      ))}
      <AddToTripSheet inspiration={adding} onClose={() => setAdding(null)} />
      <InspirationFilterSheet
        visible={isFilterSheetOpen}
        onClose={() => setIsFilterSheetOpen(false)}
        filters={filters}
        onChange={setFilters}
        cities={cityOptions(inspirations)}
        resultCount={shown.length}
      />
    </View>
  );
}
