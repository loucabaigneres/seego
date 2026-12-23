import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { colors } from '@seego/ui';
import { cn, Text } from '@/ui';
import { MagnifyingGlassIcon } from '@/ui/icons';

import type { AddressSuggestion } from '../hooks/useAddressAutocomplete';
import type { StopLocation } from '../lib/stopForm';
import { AddressMap } from './AddressMap';
import { AddressSearchSheet } from './AddressSearchSheet';

/** Address of a stop, picked from the search, with its spot on a map. */
export function AddressField({
  location,
  error,
  disabled,
  onPick,
}: {
  location: StopLocation | null;
  error?: string;
  disabled: boolean;
  onPick: (found: AddressSuggestion) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <View className="gap-2">
      <Text aria-hidden className="font-sans-medium text-caption text-ink-secondary">
        Adresse
      </Text>
      <Pressable
        role="button"
        aria-label={`Adresse : ${location?.address ?? 'à choisir'}`}
        aria-disabled={disabled}
        disabled={disabled}
        onPress={() => setIsOpen(true)}
        className={cn(
          'min-h-14 flex-row items-center gap-3 rounded-field border bg-background px-4 py-2 active:opacity-80',
          error ? 'border-brand' : 'border-line-strong',
          disabled && 'opacity-50',
        )}
      >
        <Text tone={location ? 'default' : 'muted'} className="flex-1" numberOfLines={2}>
          {location?.address ?? 'Nom du lieu ou adresse'}
        </Text>
        <MagnifyingGlassIcon size={20} color={colors.brand} />
      </Pressable>
      {error && (
        <Text variant="caption" tone="brand">
          {error}
        </Text>
      )}
      {location && <AddressMap latitude={location.lat} longitude={location.lng} />}

      <AddressSearchSheet
        scope="address"
        visible={isOpen}
        onClose={() => setIsOpen(false)}
        onPick={onPick}
      />
    </View>
  );
}
