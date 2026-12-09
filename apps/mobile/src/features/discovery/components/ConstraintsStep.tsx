import { useState } from 'react';
import { View } from 'react-native';

import { Button, Chip, IconButton, Notice, Screen, Text } from '@/ui';
import { ArrowLeftIcon, ArrowRightIcon } from '@/ui/icons';

import {
  BUDGET_OPTIONS,
  DEPARTURE_OPTIONS,
  DURATION_OPTIONS,
  upcomingMonths,
  type ChoiceOption,
  type Constraints,
} from '../lib/constraints';
import { leaveDeck } from './DeckHeader';

interface ChoiceGroupProps<T> {
  title: string;
  options: ChoiceOption<T>[];
  value: T | null;
  onSelect: (value: T) => void;
}

/** One question: a tap selects an option, a second tap clears it. */
function ChoiceGroup<T extends string | number>({
  title,
  options,
  value,
  onSelect,
}: ChoiceGroupProps<T>) {
  return (
    <View className="gap-3">
      <Text variant="overline">{title}</Text>
      <View role="radiogroup" aria-label={title} className="flex-row flex-wrap gap-2">
        {options.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={value === option.value}
            onPress={() => onSelect(option.value)}
          />
        ))}
      </View>
    </View>
  );
}

export interface ConstraintsStepProps {
  constraints: Constraints;
  onToggle: <K extends keyof Constraints>(key: K, value: NonNullable<Constraints[K]>) => void;
  onStart: () => void;
  isStarting: boolean;
  startFailed: boolean;
}

/** The questions asked before the swipe, all optional: they set which cities are in play. */
export function ConstraintsStep({
  constraints,
  onToggle,
  onStart,
  isStarting,
  startFailed,
}: ConstraintsStepProps) {
  // Computed once: the list does not shift if the month changes while the screen is open.
  const [months] = useState(() => upcomingMonths(new Date()));

  return (
    <Screen
      scroll
      contentClassName="gap-7 pt-3"
      footer={
        <View className="gap-2 px-6 pb-4 pt-3">
          {startFailed && (
            <Notice message="Impossible de lancer la session pour le moment. Réessaie dans un instant." />
          )}
          <Button
            label="Commencer à swiper"
            icon={ArrowRightIcon}
            loading={isStarting}
            onPress={onStart}
          />
        </View>
      }
    >
      <View className="gap-3">
        <IconButton
          label="Quitter la découverte"
          icon={ArrowLeftIcon}
          onPress={leaveDeck}
          className="-ml-2"
        />
        <Text variant="title" role="heading">
          Avant de swiper
        </Text>
        <Text tone="muted">
          Tout est facultatif : réponds à ce qui compte pour toi, on ne te montrera que des villes
          qui collent.
        </Text>
      </View>

      <ChoiceGroup
        title="Quand pars-tu ?"
        options={months}
        value={constraints.month}
        onSelect={(month) => onToggle('month', month)}
      />
      <ChoiceGroup
        title="Combien de temps ?"
        options={DURATION_OPTIONS}
        value={constraints.durationDays}
        onSelect={(days) => onToggle('durationDays', days)}
      />
      <ChoiceGroup
        title="Ton budget sur place, par personne"
        options={BUDGET_OPTIONS}
        value={constraints.budgetEur}
        onSelect={(budget) => onToggle('budgetEur', budget)}
      />
      <ChoiceGroup
        title="Tu pars d’où ?"
        options={DEPARTURE_OPTIONS}
        value={constraints.departure}
        onSelect={(departure) => onToggle('departure', departure)}
      />
    </Screen>
  );
}
