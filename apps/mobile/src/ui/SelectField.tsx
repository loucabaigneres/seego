import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { colors } from '@seego/ui';

import { cn } from './cn';
import { CaretDownIcon, CheckIcon } from './icons';
import { Sheet } from './Sheet';
import { Text } from './Text';

export interface SelectOption<T> {
  value: T;
  label: string;
}

export interface SelectFieldProps<T> {
  label: string;
  value: T | null;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  /** Shown while nothing is picked. */
  placeholder: string;
  disabled?: boolean;
  className?: string;
}

/** A drop-down list: a field that opens its options in a sheet. */
export function SelectField<T extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  className,
}: SelectFieldProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <View className={cn('gap-2', className)}>
      <Text aria-hidden className="font-sans-medium text-caption text-ink-secondary">
        {label}
      </Text>
      <Pressable
        role="button"
        aria-label={`${label} : ${selected?.label ?? placeholder}`}
        aria-disabled={disabled}
        disabled={disabled}
        onPress={() => setIsOpen(true)}
        className={cn(
          'min-h-14 flex-row items-center gap-3 rounded-field border border-line-strong bg-background px-4 active:opacity-80',
          disabled && 'opacity-50',
        )}
      >
        <Text tone={selected ? 'default' : 'muted'} className="flex-1" numberOfLines={1}>
          {selected?.label ?? placeholder}
        </Text>
        <CaretDownIcon size={18} color={colors.brand} />
      </Pressable>

      <Sheet visible={isOpen} onClose={() => setIsOpen(false)} title={label}>
        <ScrollView className="max-h-[420px]" contentContainerClassName="pb-2">
          <View role="radiogroup" aria-label={label}>
            {options.map((option) => {
              const isSelected = option.value === value;
              return (
                <Pressable
                  key={option.value}
                  role="radio"
                  aria-checked={isSelected}
                  onPress={() => {
                    onChange(option.value);
                    setIsOpen(false);
                  }}
                  className="min-h-12 flex-row items-center justify-between gap-3 border-b border-line py-3 active:opacity-80"
                >
                  <Text className={cn(isSelected && 'font-sans-semibold text-brand')}>
                    {option.label}
                  </Text>
                  {isSelected && <CheckIcon size={18} color={colors.brand} />}
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </Sheet>
    </View>
  );
}
