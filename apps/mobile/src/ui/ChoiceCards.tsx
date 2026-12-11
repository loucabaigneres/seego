import { Pressable, View } from 'react-native';

import { cn } from './cn';
import { Text } from './Text';

type Level = 1 | 2 | 3;
const LEVELS: Level[] = [1, 2, 3];

export interface ChoiceCardOption<T extends string> {
  value: T;
  label: string;
  hint: string;
  /** Drawn as ●○○ / € up to ●●● / €€€. */
  level: Level;
}

export interface ChoiceCardsProps<T extends string> {
  label: string;
  /** How each option's `level` is drawn: ●○○ to ●●●, or € to €€€. */
  glyph: 'dots' | 'euros';
  options: readonly ChoiceCardOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** Three tall cards to pick one option, its hint below: the pace or the budget of a trip. */
export function ChoiceCards<T extends string>({
  label,
  glyph,
  options,
  value,
  onChange,
}: ChoiceCardsProps<T>) {
  return (
    <View className="gap-2.5">
      <Text variant="label">{label}</Text>
      <View role="radiogroup" aria-label={label} className="flex-row gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              role="radio"
              aria-checked={selected}
              aria-label={option.label}
              onPress={() => onChange(option.value)}
              className={cn(
                'h-[108px] flex-1 justify-between rounded-card p-3.5 active:opacity-80',
                selected ? 'bg-brand' : 'bg-surface',
              )}
            >
              {glyph === 'dots' ? (
                <View aria-hidden className="h-7 flex-row items-center gap-1">
                  {LEVELS.map((dot) => (
                    <View
                      key={dot}
                      className={cn(
                        'size-[9px] rounded-full',
                        selected ? 'bg-accent' : 'bg-brand',
                        dot > option.level && 'opacity-25',
                      )}
                    />
                  ))}
                </View>
              ) : (
                <Text
                  aria-hidden
                  variant="section"
                  className={cn(
                    'text-[28px] leading-[28px]',
                    selected ? 'text-accent' : 'text-brand',
                  )}
                >
                  {'€'.repeat(option.level)}
                </Text>
              )}
              <Text
                className={cn(
                  'font-sans-semibold text-control',
                  selected ? 'text-ink-inverse' : 'text-ink',
                )}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption">{options.find((option) => option.value === value)?.hint}</Text>
    </View>
  );
}
