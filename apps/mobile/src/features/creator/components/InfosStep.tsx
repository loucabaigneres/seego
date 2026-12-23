import { View } from 'react-native';

import { pluralize } from '@/domain/date';
import { Chip, NumberStepper, Text, TextField } from '@/ui';
import { CalendarIcon } from '@/ui/icons';

import type { TripWizardState } from '../hooks/useTripWizard';
import {
  digitsOnly,
  DURATION_RANGE,
  FEATURE_OPTIONS,
  MAX_LENGTH,
  toggleFeature,
  toggleTransport,
  TRANSPORT_OPTIONS,
} from '../lib/tripInfos';
import { DestinationField } from './DestinationField';

/** Wizard step « 2 · Infos »: what travelers read before opening the trip. */
export function InfosStep({ form, errors, change }: Pick<TripWizardState, 'form' | 'errors' | 'change'>) {
  const field = (
    key: 'title' | 'bestPeriod' | 'featuresNote' | 'shortDescription',
  ) => ({
    value: form[key],
    error: errors[key],
    maxLength: MAX_LENGTH[key],
    onChangeText: (text: string) => change({ [key]: text }),
  });

  return (
    <View className="gap-6">
      <View className="gap-2">
        <Text variant="title" role="heading">
          L’essentiel, en quelques mots
        </Text>
        <Text tone="muted">Ces infos sont visibles par tout le monde, avant l’achat.</Text>
      </View>

      <TextField
        label="Titre du voyage"
        placeholder="Naples et la côte amalfitaine"
        {...field('title')}
      />
      <DestinationField
        country={form.country}
        region={form.region}
        error={errors.country}
        onChange={change}
      />
      <NumberStepper
        label="Durée en jours"
        icon={CalendarIcon}
        value={form.durationDays}
        min={DURATION_RANGE.min}
        max={DURATION_RANGE.max}
        format={(days) => pluralize(days, 'jour')}
        onChange={(durationDays) => change({ durationDays })}
      />
      <TextField
        label="Budget par personne (facultatif)"
        placeholder="850"
        suffix="€"
        keyboardType="number-pad"
        maxLength={MAX_LENGTH.budget}
        value={form.budget}
        onChangeText={(text) => change({ budget: digitsOnly(text) })}
      />
      <TextField
        label="Meilleure période (facultatif)"
        placeholder="Mai à juin"
        {...field('bestPeriod')}
      />

      <View className="gap-3">
        <Text variant="label">Transports sur place</Text>
        <View className="flex-row flex-wrap gap-2">
          {TRANSPORT_OPTIONS.map(({ id, label }) => (
            <Chip
              key={id}
              label={label}
              selected={form.transports.includes(id)}
              onPress={() => change({ transports: toggleTransport(form.transports, id) })}
            />
          ))}
        </View>
      </View>

      <View className="gap-3">
        <View className="gap-1">
          <Text variant="label">Particularités du voyage</Text>
          <Text variant="caption">
            Ce que les voyageurs doivent savoir : régime alimentaire, public, accessibilité.
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {FEATURE_OPTIONS.map(({ id, label }) => (
            <Chip
              key={id}
              label={label}
              selected={form.features.includes(id)}
              onPress={() => change({ features: toggleFeature(form.features, id) })}
            />
          ))}
        </View>
        <TextField
          label="Autre précision (facultatif)"
          placeholder="Ex. : végétarien sauf le jour 3"
          {...field('featuresNote')}
        />
      </View>

      <TextField
        label="Description courte"
        placeholder="Mon itinéraire exact, avec mes adresses testées."
        multiline
        numberOfLines={4}
        counter={`${form.shortDescription.length} / ${MAX_LENGTH.shortDescription}`}
        {...field('shortDescription')}
      />
    </View>
  );
}
