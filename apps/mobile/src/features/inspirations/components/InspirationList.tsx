import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { colors } from '@seego/ui';
import { Button, cn, EmptyState, ErrorState, Notice, Skeleton, Text } from '@/ui';
import { MagnifyingGlassIcon, MapPinIcon, PlayIcon, PlusIcon } from '@/ui/icons';

import { useDeleteInspiration } from '../hooks/useDeleteInspiration';
import { useMyInspirations } from '../hooks/useMyInspirations';
import { cityOptions, filterInspirations, hasActiveFilter, NO_FILTERS } from '../lib/filters';
import { AddToTripSheet, type AddToTripSheetProps } from './AddToTripSheet';
import { InspirationCard } from './InspirationCard';
import { InspirationFilterBar } from './InspirationFilterBar';
import { InspirationFilterSheet } from './InspirationFilterSheet';

/** Place tags popping out of the video, the front one last. */
const PLACE_TAGS = [
  { card: 'bg-surface', style: { left: '47%', top: 76, transform: [{ rotate: '-3deg' }] } },
  { card: 'bg-accent', style: { left: '52%', top: 22, transform: [{ rotate: '5deg' }] } },
] as const;

/** A video with the places it holds popping out: what importing a link does. */
function VideoToPlaces() {
  return (
    <View aria-hidden className="h-32">
      <View
        className="absolute h-32 w-[78px] items-center justify-center rounded-xl bg-brand"
        style={{ left: '30%', transform: [{ rotate: '-6deg' }] }}
      >
        <PlayIcon size={28} weight="fill" color={colors.accent} />
      </View>
      {PLACE_TAGS.map(({ card, style }) => (
        <View
          key={card}
          className={cn('absolute h-9 flex-row items-center gap-2 rounded-full px-3', card)}
          style={style}
        >
          <MapPinIcon size={16} weight="fill" color={colors.brand} />
          <View className="h-2 w-14 rounded-full bg-line-strong" />
        </View>
      ))}
    </View>
  );
}

/** No inspiration yet: what importing does, and the button to import a first one. */
function NoInspirations() {
  return (
    <View className="gap-5 pt-2">
      <VideoToPlaces />
      <View className="items-center gap-1">
        <Text variant="label" className="text-[15px] leading-5">
          Pas encore d’inspiration
        </Text>
        <Text variant="caption" className="max-w-[300px] text-center">
          Colle le lien d’un TikTok ou d’un Reel, on repère les lieux pour toi.
        </Text>
      </View>
      <Button label="Importer" icon={PlusIcon} onPress={() => router.push('/inspiration/import')} />
    </View>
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
