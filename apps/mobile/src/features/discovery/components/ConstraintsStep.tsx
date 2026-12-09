import { Pressable, View } from 'react-native';

import { addDays, parseIsoDate } from '@/domain/date';
import {
  Button,
  Chip,
  DateField,
  ErrorState,
  IconButton,
  Notice,
  Screen,
  SelectField,
  Skeleton,
  Text,
  TextField,
} from '@/ui';
import { ArrowLeftIcon, ArrowRightIcon } from '@/ui/icons';

import {
  DEPARTURE_OPTIONS,
  MAX_STAY_DAYS,
  shownDuration,
  withCountry,
  withStartDate,
  type PickableDestinations,
  type ConstraintsErrors,
  type ConstraintsForm,
} from '../lib/constraints';
import { leaveDeck } from './DeckHeader';

export interface ConstraintsStepProps {
  form: ConstraintsForm;
  onChange: (form: ConstraintsForm) => void;
  errors: ConstraintsErrors;
  onStart: () => void;
  isStarting: boolean;
  startFailed: boolean;
  /** The countries and cities that can be picked. */
  destinations: {
    data: PickableDestinations;
    isLoading: boolean;
    hasFailed: boolean;
    retry: () => void;
  };
}

/** Value of the "every city" option: the swipe then finds the city within the country. */
const ANY_CITY = 0;

/** The questions asked before the swipe, all optional: they set which cities are in play. */
export function ConstraintsStep({
  form,
  onChange,
  errors,
  onStart,
  isStarting,
  startFailed,
  destinations,
}: ConstraintsStepProps) {
  const cities = destinations.data.find((entry) => entry.country === form.country)?.cities ?? [];
  const hasBothDates = !!form.startDate && !!form.endDate;
  const set = <K extends keyof ConstraintsForm>(key: K, value: ConstraintsForm[K]) =>
    onChange({ ...form, [key]: value });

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

      <View className="gap-2.5">
        {destinations.isLoading ? (
          <View aria-busy className="gap-2.5">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </View>
        ) : destinations.hasFailed ? (
          <ErrorState title="Impossible de charger les pays" onRetry={destinations.retry} />
        ) : (
          <>
            <SelectField
              label="Pays"
              placeholder="Je ne sais pas encore"
              value={form.country ?? ''}
              options={[
                { value: '', label: 'Je ne sais pas encore' },
                ...destinations.data.map((entry) => ({
                  value: entry.country,
                  label: entry.country,
                })),
              ]}
              onChange={(country) => onChange(withCountry(form, country || null))}
            />
            <SelectField
              label="Ville"
              placeholder={form.country ? 'Toutes les villes' : 'Choisis d’abord un pays'}
              value={form.country ? (form.cityId ?? ANY_CITY) : null}
              options={[
                { value: ANY_CITY, label: 'Toutes les villes' },
                ...cities.map((city) => ({ value: city.id, label: city.name })),
              ]}
              onChange={(id) => set('cityId', id === ANY_CITY ? null : id)}
              disabled={!form.country}
            />
            <Text variant="caption">
              {form.cityId !== null
                ? 'Tu ne swiperas que les lieux de cette ville.'
                : 'Sans pays, tes swipes trouvent la destination.'}
            </Text>
          </>
        )}
      </View>

      <View className="gap-2.5">
        <DateField
          label="Date de départ"
          value={form.startDate || null}
          minimumDate={new Date()}
          onChange={(iso) => onChange(withStartDate(form, iso))}
        />
        <DateField
          label="Date de retour"
          value={form.endDate || null}
          placeholder={form.startDate ? 'Choisir une date' : 'Choisis d’abord le départ'}
          minimumDate={form.startDate ? parseIsoDate(form.startDate) : new Date()}
          maximumDate={
            form.startDate ? parseIsoDate(addDays(form.startDate, MAX_STAY_DAYS - 1)) : undefined
          }
          error={errors.endDate}
          onChange={(iso) => set('endDate', iso)}
        />
        {(form.startDate || form.endDate) && (
          <Pressable
            role="button"
            onPress={() => onChange({ ...form, startDate: '', endDate: '' })}
            hitSlop={8}
            className="self-start active:opacity-80"
          >
            <Text variant="label" tone="brand" className="text-control underline">
              Effacer les dates
            </Text>
          </Pressable>
        )}
      </View>

      <TextField
        label="Durée du séjour"
        value={shownDuration(form)}
        onChangeText={(text) => set('durationDays', text)}
        editable={!hasBothDates}
        keyboardType="number-pad"
        placeholder="4"
        suffix="jours"
        error={errors.durationDays}
        counter={hasBothDates ? 'D’après tes dates' : undefined}
      />

      <View className="gap-1.5">
        <TextField
          label="Ton budget sur place, par personne"
          value={form.budgetEur}
          onChangeText={(text) => set('budgetEur', text)}
          keyboardType="number-pad"
          placeholder="600"
          suffix="€"
          error={errors.budgetEur}
        />
        <Text variant="caption">Hébergement, repas et visites, sans le transport.</Text>
      </View>

      <View className="gap-3">
        <Text variant="overline">Tu pars d’où ?</Text>
        <View role="radiogroup" aria-label="Ville de départ" className="flex-row flex-wrap gap-2">
          {DEPARTURE_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={form.departure === option.value}
              onPress={() =>
                set('departure', form.departure === option.value ? null : option.value)
              }
            />
          ))}
        </View>
      </View>
    </Screen>
  );
}
