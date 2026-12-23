import { Pressable, ScrollView, View } from 'react-native';

import { EmptyState, ErrorState, LoadingState, SearchField, Sheet, Text } from '@/ui';
import { MapPinIcon } from '@/ui/icons';

import { useAddressAutocomplete, type AddressSuggestion } from '../hooks/useAddressAutocomplete';

const TEXTS = {
  destination: {
    title: 'Ta destination',
    placeholder: 'Pays, région ou ville',
    hint: 'Tape au moins 3 lettres, par exemple « Ita » pour Italie.',
    empty: 'Aucune destination trouvée',
    emptyHint: 'Vérifie l’orthographe ou essaie un lieu plus grand.',
  },
  address: {
    title: 'L’adresse de l’étape',
    placeholder: 'Nom du lieu ou adresse',
    hint: 'Tape le nom du lieu et sa ville, ou son adresse.',
    empty: 'Aucune adresse trouvée',
    emptyHint: 'Essaie la rue et la ville : tu pourras donner le nom du lieu ensuite.',
  },
} as const;

/** What tells two results apart, under the name: « Campanie, Italie », nothing for a country. */
const detailOf = (scope: keyof typeof TEXTS, { name, address, state, country }: AddressSuggestion) =>
  scope === 'address'
    ? address
    : [state, country].filter((part) => part && part !== name).join(', ');

/** Search of a destination (country, region, city) or of a precise address. */
export function AddressSearchSheet({
  scope,
  visible,
  onClose,
  onPick,
}: {
  scope: keyof typeof TEXTS;
  visible: boolean;
  onClose: () => void;
  onPick: (suggestion: AddressSuggestion) => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={TEXTS[scope].title}>
      <Search
        scope={scope}
        onPick={(suggestion) => {
          onPick(suggestion);
          onClose();
        }}
      />
    </Sheet>
  );
}

function Search({
  scope,
  onPick,
}: {
  scope: keyof typeof TEXTS;
  onPick: (suggestion: AddressSuggestion) => void;
}) {
  const search = useAddressAutocomplete(scope);
  const texts = TEXTS[scope];

  return (
    <View className="gap-3">
      <SearchField
        value={search.query}
        onChangeText={search.setQuery}
        placeholder={texts.placeholder}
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
            {texts.hint}
          </Text>
        )}
        {search.status === 'loading' && <LoadingState />}
        {search.status === 'error' && (
          <ErrorState message={search.errorMessage ?? undefined} onRetry={search.retry} />
        )}
        {search.status === 'empty' && (
          <EmptyState icon={MapPinIcon} title={texts.empty} description={texts.emptyHint} />
        )}
        {search.status === 'results' &&
          search.suggestions.map((suggestion) => {
            const { name } = suggestion;
            const detail = detailOf(scope, suggestion);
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
                  <Text variant="caption" numberOfLines={2}>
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
