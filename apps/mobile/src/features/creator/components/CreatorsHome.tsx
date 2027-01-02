import { FlatList, RefreshControl, ScrollView, View } from 'react-native';

import { colors } from '@seego/ui';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  SearchField,
  SegmentedControl,
  Skeleton,
  Spinner,
  Text,
  type Segment,
} from '@/ui';
import { MagnifyingGlassIcon, VideoCameraIcon } from '@/ui/icons';

import { useCreatorsFeed, type FeedSort } from '../hooks/useCreatorsFeed';
import { useCreatorsSearch, type CreatorsSearch } from '../hooks/useCreatorsSearch';
import { CreatorRow } from './TopCreators';
import { TripCard } from './TripCard';

// « Achetés » joins them with the payment (T-958).
const SORTS: readonly Segment<FeedSort>[] = [
  { value: 'likes', label: 'Likés' },
  { value: 'copies', label: 'Copiés' },
];

/** The Creators tab: a search, or the most liked creators and their trips. */
export function CreatorsHome() {
  const search = useCreatorsSearch();
  return (
    <Screen edges={['top']} contentClassName="p-0">
      <View className="px-6 pb-3 pt-3">
        <SearchField
          value={search.query}
          onChangeText={search.setQuery}
          placeholder="Chercher un créateur, une ville…"
        />
      </View>
      {search.isSearching ? <Results search={search} /> : <Feed />}
    </Screen>
  );
}

function Feed() {
  const feed = useCreatorsFeed();

  return (
    <FlatList
      data={feed.trips}
      keyExtractor={(trip) => trip.id}
      renderItem={({ item }) => <TripCard trip={item} />}
      contentContainerClassName="grow gap-4 px-6 pb-6 pt-3"
      showsVerticalScrollIndicator={false}
      onEndReached={feed.hasMoreFailed ? undefined : feed.loadMore}
      onEndReachedThreshold={0.5}
      refreshControl={
        <RefreshControl
          refreshing={feed.isRefreshing}
          onRefresh={() => void feed.refresh()}
          tintColor={colors.brand}
          colors={[colors.brand]}
        />
      }
      ListHeaderComponent={
        <View className="gap-7">
          <View className="gap-2">
            <Text variant="overline">Créateurs</Text>
            <Text variant="title" role="heading">
              Pars dans les pas de ceux qui l’ont vécu.
            </Text>
          </View>
          {feed.creators.length > 0 && (
            <View className="gap-3.5">
              <Text variant="section" role="heading">
                Les plus likés du moment
              </Text>
              <CreatorRow creators={feed.creators} />
            </View>
          )}
          <View className="gap-3.5">
            <Text variant="section" role="heading">
              Voyages
            </Text>
            <SegmentedControl segments={SORTS} value={feed.sort} onChange={feed.setSort} />
          </View>
        </View>
      }
      ListEmptyComponent={
        feed.isLoading ? (
          <View className="gap-4" aria-busy>
            <Skeleton className="h-80 rounded-card" />
            <Skeleton className="h-80 rounded-card" />
          </View>
        ) : feed.hasFailed ? (
          <ErrorState title="Voyages indisponibles" onRetry={feed.retry} />
        ) : (
          <EmptyState
            icon={VideoCameraIcon}
            title="Les premiers voyages arrivent"
            description="Nos créateurs préparent leurs itinéraires. Reviens bientôt les découvrir."
          />
        )
      }
      ListFooterComponent={
        feed.isLoadingMore ? (
          <Spinner />
        ) : feed.hasMoreFailed ? (
          <Button label="Charger la suite" variant="outline" onPress={feed.loadMore} />
        ) : undefined
      }
    />
  );
}

function Results({ search }: { search: CreatorsSearch }) {
  const { results } = search;
  if (!results) {
    return search.hasFailed ? (
      <ErrorState title="Recherche indisponible" onRetry={search.retry} />
    ) : (
      <LoadingState />
    );
  }
  const { creators, trips } = results;
  if (creators.length === 0 && trips.length === 0) {
    return (
      <EmptyState
        icon={MagnifyingGlassIcon}
        title="Aucun résultat"
        description="Essaie un autre créateur, une ville ou un pays."
      />
    );
  }
  return (
    <ScrollView
      contentContainerClassName="gap-7 px-6 pb-6 pt-3"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {creators.length > 0 && (
        <View className="gap-3.5">
          <Text variant="section" role="heading">
            Créateurs
          </Text>
          <CreatorRow creators={creators} />
        </View>
      )}
      {trips.length > 0 && (
        <View className="gap-4">
          <Text variant="section" role="heading">
            Voyages
          </Text>
          {trips.map((trip) => (
            <TripCard key={trip.id} trip={trip} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}
