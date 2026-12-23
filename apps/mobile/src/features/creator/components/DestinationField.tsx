import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { colors } from '@seego/ui';
import { cn, EmptyState, ErrorState, LoadingState, SearchField, Sheet, Text } from '@/ui';
import { MagnifyingGlassIcon, MapPinIcon } from '@/ui/icons';

import { useAddressAutocomplete, type AddressSuggestion } from '../hooks/useAddressAutocomplete';
import { destinationLabel, toDestination } from '../lib/tripInfos';

type Destination = { country: string; region: string };

/** Country, region or city of the trip: picked from a search, so names are always spelled the same. */
export function DestinationField({
  country,
  region,
  error,
  onChange,
}: Destination & { error?: string; onChange: (destination: Destination) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const label = destinationLabel(country, region);

  return (
    <View className="gap-2">
      <Text aria-hidden className="font-sans-medium text-caption text-ink-secondary">
        Destination
      </Text>
      <Pressable
        role="button"
        aria-label={`Destination : ${label || 'à choisir'}`}
        onPress={() => setIsOpen(true)}
        className={cn(
          'min-h-14 flex-row items-center gap-3 rounded-field border bg-background px-4 active:opacity-80',
          error ? 'border-brand' : 'border-line-strong',
        )}
      >
        <Text tone={label ? 'default' : 'muted'} className="flex-1" numberOfLines={1}>
          {label || 'Pays, région ou ville'}
        </Text>
        <MagnifyingGlassIcon size={20} color={colors.brand} />
      </Pressable>
      {error && (
        <Text variant="caption" tone="brand">
          {error}
        </Text>
      )}

      <Sheet visible={isOpen} onClose={() => setIsOpen(false)} title="Ta destination">
        <DestinationSearch
          onPick={(suggestion) => {
            onChange(toDestination(suggestion));
            setIsOpen(false);
          }}
        />
      </Sheet>
    </View>
  );
}

function DestinationSearch({ onPick }: { onPick: (suggestion: AddressSuggestion) => void }) {
  const search = useAddressAutocomplete('destination');

  return (
    <View className="gap-3">
      <SearchField
        value={search.query}
        onChangeText={search.setQuery}
        placeholder="Pays, région ou ville"
        autoFocus
      />
      {/* Fixed height: the sheet does not jump while the results change. */}
      <ScrollView
        className="h-[280px]"
        contentContainerClassName="grow"
        keyboardShouldPersistTaps="handled"
      >
        {search.status === 'idle' && (
          <Text tone="muted" className="py-3">
            Tape au moins 3 lettres, par exemple « Ita » pour Italie.
          </Text>
        )}
        {search.status === 'loading' && <LoadingState />}
        {search.status === 'error' && (
          <ErrorState message={search.errorMessage ?? undefined} onRetry={search.retry} />
        )}
        {search.status === 'empty' && (
          <EmptyState
            icon={MapPinIcon}
            title="Aucune destination trouvée"
            description="Vérifie l’orthographe ou essaie un lieu plus grand."
          />
        )}
        {search.status === 'results' &&
          search.suggestions.map((suggestion) => {
            const { name, state, country } = suggestion;
            // « Campanie, Italie » under Naples, nothing under a country.
            const detail = [state, country].filter((part) => part && part !== name).join(', ');
            return (
              <Pressable
                key={suggestion.id}
                role="button"
                aria-label={[name, detail].filter(Boolean).join(', ')}
                onPress={() => onPick(suggestion)}
                className="min-h-14 justify-center border-b border-line py-2 active:opacity-80"
              >
                <Text variant="label" numberOfLines={1}>
                  {name}
                </Text>
                {detail ? (
                  <Text variant="caption" numberOfLines={1}>
                    {detail}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
      </ScrollView>
      <Text variant="caption">© les contributeurs d’OpenStreetMap</Text>
    </View>
  );
}
