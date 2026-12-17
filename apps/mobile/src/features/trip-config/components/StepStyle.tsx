import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ChoiceCards, Text } from '@/ui';

import { BUDGET_OPTIONS, INTENSITY_OPTIONS } from '../options';
import type { StepProps } from './StepTravelers';

export function StepStyle({ values, dispatch, knownBudgetEur }: StepProps) {
  // The budget typed before the swipe already set the level: only asked again on request.
  const [isChangingBudget, setIsChangingBudget] = useState(false);

  return (
    <View className="gap-6">
      <ChoiceCards
        label="Rythme souhaité"
        glyph="dots"
        options={INTENSITY_OPTIONS}
        value={values.intensity}
        onChange={(value) => dispatch({ type: 'set', field: 'intensity', value })}
      />
      {knownBudgetEur !== null && !isChangingBudget ? (
        <View className="flex-row items-center gap-3 rounded-card bg-surface p-4">
          <View className="flex-1 gap-0.5">
            <Text variant="label">Budget sur place</Text>
            <Text variant="caption">
              {knownBudgetEur.toLocaleString('fr-FR')} € par personne, indiqué avant le swipe
            </Text>
          </View>
          <Pressable
            role="button"
            onPress={() => setIsChangingBudget(true)}
            hitSlop={8}
            className="active:opacity-80"
          >
            <Text variant="label" tone="brand" className="text-control underline">
              Changer
            </Text>
          </Pressable>
        </View>
      ) : (
        <ChoiceCards
          label="Budget moyen par personne"
          glyph="euros"
          options={BUDGET_OPTIONS}
          value={values.averagePrice}
          onChange={(value) => dispatch({ type: 'set', field: 'averagePrice', value })}
        />
      )}
    </View>
  );
}
