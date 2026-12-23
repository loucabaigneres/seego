import { Pressable, View } from 'react-native';

import { colors } from '@seego/ui';
import { cn, Text } from '@/ui';

import type { StopType } from '../lib/stopForm';
import { STOP_TYPES } from './stop-types';

const TYPES = Object.keys(STOP_TYPES) as StopType[];

export function StopTypePicker({
  value,
  error,
  onChange,
}: {
  value: StopType | null;
  error?: string;
  onChange: (type: StopType) => void;
}) {
  return (
    <View className="gap-2">
      <Text aria-hidden className="font-sans-medium text-caption text-ink-secondary">
        Type d’étape
      </Text>
      <View role="radiogroup" aria-label="Type d’étape" className="flex-row gap-2">
        {TYPES.map((type) => {
          const { label, icon: Icon } = STOP_TYPES[type];
          const selected = type === value;
          return (
            <Pressable
              key={type}
              role="radio"
              aria-checked={selected}
              aria-label={label}
              onPress={() => onChange(type)}
              className={cn(
                'min-h-[72px] flex-1 items-center justify-center gap-1 rounded-field border px-1 active:opacity-80',
                selected ? 'border-brand bg-brand' : 'border-line-strong bg-background',
                error && 'border-brand',
              )}
            >
              <Icon size={24} color={selected ? colors.accent : colors.brand} />
              <Text
                variant="caption"
                className={cn('font-sans-semibold', selected ? 'text-accent' : 'text-ink')}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error && (
        <Text variant="caption" tone="brand">
          {error}
        </Text>
      )}
    </View>
  );
}
