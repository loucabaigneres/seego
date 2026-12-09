import { View } from 'react-native';

import { Button, ErrorState, Notice, SelectField, Skeleton, Text } from '@/ui';
import { ArrowRightIcon, MapPinIcon } from '@/ui/icons';
import { colors } from '@seego/ui';

import type { useDestinationPicker } from '../hooks/useDestinationPicker';

/** Value of the "every city" option: the swipe then finds the city within the country. */
const ANY_CITY = 0;

/** The other way to start: a country, or a city of it, the user already has in mind. */
export function DestinationPicker({ picker }: { picker: ReturnType<typeof useDestinationPicker> }) {
  return (
    <View className="gap-4 rounded-card bg-surface p-5">
      <View className="flex-row items-start gap-3">
        <MapPinIcon size={24} color={colors.brand} />
        <View className="flex-1 gap-1">
          <Text variant="section" role="heading">
            J’ai une destination en tête
          </Text>
          <Text tone="muted">Choisis un pays, ou une ville : tu ne swiperas que là.</Text>
        </View>
      </View>

      {picker.isLoading ? (
        <View aria-busy className="gap-2.5">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </View>
      ) : picker.hasFailed ? (
        <ErrorState title="Impossible de charger les destinations" onRetry={picker.retry} />
      ) : (
        <View className="gap-2.5">
          <SelectField
            label="Pays"
            placeholder="Choisis un pays"
            value={picker.country}
            options={picker.countries.map((entry) => ({ value: entry.country, label: entry.country }))}
            onChange={picker.selectCountry}
          />
          <SelectField
            label="Ville (facultatif)"
            placeholder={picker.country ? 'Toutes les villes' : 'Choisis d’abord un pays'}
            value={picker.cityId ?? (picker.country ? ANY_CITY : null)}
            options={[
              { value: ANY_CITY, label: 'Toutes les villes' },
              ...picker.cities.map((city) => ({ value: city.id, label: city.name })),
            ]}
            onChange={(id) => picker.selectCity(id === ANY_CITY ? null : id)}
            disabled={!picker.country}
          />
        </View>
      )}

      {picker.startFailed && (
        <Notice message="Impossible de lancer le swipe pour le moment. Vérifie ta connexion et réessaie." />
      )}
      <Button
        label="Swiper ici"
        icon={ArrowRightIcon}
        loading={picker.isStarting}
        disabled={!picker.canStart}
        onPress={picker.start}
      />
    </View>
  );
}
