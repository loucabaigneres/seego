import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { formatDate, parseIsoDate, toIsoDate } from '@/domain/date';
import { colors } from '@seego/ui';

import { Button } from './Button';
import { cn } from './cn';
import { IconButton } from './IconButton';
import { CalendarIcon, ClockIcon, XIcon } from './icons';
import { Sheet } from './Sheet';
import { Text } from './Text';

export interface DateFieldProps {
  label: string;
  /** `date` (default) or `time` of the day. */
  mode?: 'date' | 'time';
  /** `YYYY-MM-DD`, or `HH:MM` for a time; null when empty. */
  value: string | null;
  onChange: (value: string) => void;
  /** Lets the value be emptied. */
  onClear?: () => void;
  placeholder?: string;
  minimumDate?: Date;
  maximumDate?: Date;
  error?: string;
  className?: string;
}

/** Today at `HH:MM`, local time. */
function parseTime(value: string) {
  const [hours, minutes] = value.split(':').map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date;
}
const toTime = (date: Date) =>
  [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');

/** A field that opens the system date or time picker: a dialog on Android, a sheet on iOS. */
export function DateField({
  label,
  mode = 'date',
  value,
  onChange,
  onClear,
  placeholder = mode === 'time' ? 'Choisir une heure' : 'Choisir une date',
  minimumDate,
  maximumDate,
  error,
  className,
}: DateFieldProps) {
  const [draft, setDraft] = useState<Date | null>(null);
  const isTime = mode === 'time';
  const empty = isTime ? parseTime('12:00') : (minimumDate ?? new Date());
  const current = value ? (isTime ? parseTime(value) : parseIsoDate(value)) : empty;
  const display = value ? (isTime ? value : formatDate(current, 'long')) : placeholder;
  const change = (date: Date) => onChange(isTime ? toTime(date) : toIsoDate(date));
  const Icon = isTime ? ClockIcon : CalendarIcon;

  const open = () => {
    if (Platform.OS !== 'android') {
      setDraft(current);
      return;
    }
    DateTimePickerAndroid.open({
      mode,
      is24Hour: true,
      value: current,
      minimumDate,
      maximumDate,
      onValueChange: (_, date) => change(date),
    });
  };

  return (
    <View className={cn('gap-2', className)}>
      <Text aria-hidden className="font-sans-medium text-caption text-ink-secondary">
        {label}
      </Text>
      <Pressable
        role="button"
        aria-label={`${label} : ${display}`}
        aria-invalid={!!error}
        onPress={open}
        className={cn(
          'min-h-14 flex-row items-center gap-3 rounded-field border bg-background px-4 active:opacity-80',
          error ? 'border-brand' : 'border-line-strong',
        )}
      >
        <Icon size={20} color={colors.brand} />
        <Text tone={value ? 'default' : 'muted'} className="flex-1">
          {display}
        </Text>
        {value && onClear && (
          <IconButton label={`Effacer : ${label}`} icon={XIcon} onPress={onClear} className="-mr-3" />
        )}
      </Pressable>
      {error && (
        <Text variant="caption" tone="brand">
          {error}
        </Text>
      )}

      {Platform.OS === 'ios' && (
        <Sheet visible={draft !== null} onClose={() => setDraft(null)} title={label}>
          {draft && (
            <DateTimePicker
              mode={mode}
              display={isTime ? 'spinner' : 'inline'}
              is24Hour
              value={draft}
              minimumDate={minimumDate}
              maximumDate={maximumDate}
              locale="fr-FR"
              themeVariant="light"
              accentColor={colors.brand}
              onValueChange={(_, date) => setDraft(date)}
            />
          )}
          <Button
            label="Valider"
            className="mt-4"
            onPress={() => {
              if (draft) change(draft);
              setDraft(null);
            }}
          />
        </Sheet>
      )}
    </View>
  );
}
