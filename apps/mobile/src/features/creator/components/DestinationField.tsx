import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { colors } from '@seego/ui';
import { cn, Text } from '@/ui';
import { MagnifyingGlassIcon } from '@/ui/icons';

import { destinationLabel, toDestination } from '../lib/tripInfos';
import { AddressSearchSheet } from './AddressSearchSheet';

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

      <AddressSearchSheet
        scope="destination"
        visible={isOpen}
        onClose={() => setIsOpen(false)}
        onPick={(suggestion) => onChange(toDestination(suggestion))}
      />
    </View>
  );
}
