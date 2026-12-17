import { View } from 'react-native';

import { useHardwareBack } from '@/hooks/useHardwareBack';
import { addDays, parseIsoDate, pluralize, tripDurationDays } from '@/domain/date';
import {
  CONSTRAINT_GROUPS,
  INTENSITY_OPTIONS,
  TRAVELERS_RANGE,
  type ConstraintList,
} from '@/domain/traveler';
import { MAX_TRIP_DAYS } from '@/domain/trip';
import {
  Button,
  Chip,
  ChoiceCards,
  DateField,
  ErrorState,
  Notice,
  NumberStepper,
  Reveal,
  Screen,
  SelectField,
  Skeleton,
  StepHeader,
  Text,
  TextField,
} from '@/ui';
import { ArrowRightIcon, CheckIcon, PlusIcon, UsersThreeIcon } from '@/ui/icons';

import {
  budgetAdvice,
  budgetAdviceMessage,
  withAge,
  withCountry,
  withStartDate,
  withToggled,
  withTravelerCount,
  type ConstraintsErrors,
  type ConstraintsForm,
  type FormStep,
  type PickableDestinations,
} from '../lib/constraints';
import { leaveDeck } from './DeckHeader';

export interface ConstraintsStepProps {
  form: ConstraintsForm;
  onChange: (form: ConstraintsForm) => void;
  errors: ConstraintsErrors;
  /** The step shown, its position and how many there are (2 for guests, 3 otherwise). */
  step: { key: FormStep; index: number; count: number };
  /** "Suivant", then "Continuer" when the quiz comes next, "Commencer à swiper" otherwise. */
  onStart: () => void;
  startLabel: string;
  /** Back to the previous step; absent on the first one, where back leaves the discovery. */
  onBack?: () => void;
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

const STEP_COPY: Record<FormStep, { title: string; subtitle: string }> = {
  trip: {
    title: 'Avant de swiper',
    subtitle:
      'Tes dates, et si tu veux un pays et un budget : on ne te montre que des villes qui collent.',
  },
  travelers: {
    title: 'Qui part ?',
    subtitle: 'Les voyageurs et ton rythme. Les réponses par défaut te vont ? Passe à la suite.',
  },
  details: {
    title: 'Les derniers détails',
    subtitle: 'Tout est facultatif : dis-nous seulement ce qui compte pour toi.',
  },
};

/**
 * The questions asked before the swipe, in steps: where, when and how much (they set which
 * cities are in play), who travels and at what pace, then diet and health. The itinerary is
 * built from these answers once the destination is found.
 */
export function ConstraintsStep({
  form,
  onChange,
  errors,
  step,
  onStart,
  startLabel,
  onBack,
  isStarting,
  startFailed,
  destinations,
}: ConstraintsStepProps) {
  const copy = STEP_COPY[step.key];
  // Android's back goes to the previous step rather than leaving the form.
  useHardwareBack(() => {
    if (!onBack) return false;
    onBack();
    return true;
  });

  return (
    <Screen
      scroll
      contentClassName="gap-7 pt-3"
      footer={
        <View className="gap-2 px-6 pb-4 pt-3">
          {startFailed && (
            <Notice message="Impossible de lancer la session pour le moment. Réessaie dans un instant." />
          )}
          <Button label={startLabel} icon={ArrowRightIcon} loading={isStarting} onPress={onStart} />
        </View>
      }
    >
      <View className="gap-3">
        <StepHeader
          label={`Étape ${step.index + 1} sur ${step.count}`}
          backLabel={onBack ? 'Revenir à l’étape précédente' : 'Quitter la découverte'}
          progress={step.index / step.count}
          onBack={onBack ?? leaveDeck}
          className="-ml-2"
        />
        <Text variant="title" role="heading">
          {copy.title}
        </Text>
        <Text tone="muted">{copy.subtitle}</Text>
      </View>

      {/* `key` restarts the entrance animation on each step. */}
      <Reveal key={step.key} className="gap-7">
        {step.key === 'trip' && (
          <TripFields form={form} onChange={onChange} errors={errors} destinations={destinations} />
        )}
        {step.key === 'travelers' && (
          <TravelersFields form={form} onChange={onChange} errors={errors} />
        )}
        {/* Guests are not asked about health (no account, no consent): the swipe cannot rule out what does not suit them. */}
        {step.key === 'travelers' && step.index === step.count - 1 && (
          <Text variant="caption" tone="muted" className="mt-6">
            Connecte-toi pour exclure les activités qui ne te sont pas adaptées (grossesse, mobilité
            réduite, vertige…).
          </Text>
        )}
        {step.key === 'details' && <DetailsFields form={form} onChange={onChange} />}
      </Reveal>
    </Screen>
  );
}

type FieldsProps = Pick<ConstraintsStepProps, 'form' | 'onChange'>;

/** Step 1: the country or city, the dates (required) and the budget. */
function TripFields({
  form,
  onChange,
  errors,
  destinations,
}: FieldsProps & Pick<ConstraintsStepProps, 'errors' | 'destinations'>) {
  const cities = destinations.data.find((entry) => entry.country === form.country)?.cities ?? [];
  const days =
    form.startDate && form.endDate && form.endDate >= form.startDate
      ? tripDurationDays(form.startDate, form.endDate)
      : 0;
  const advice = budgetAdvice(form, destinations.data);
  const set = <K extends keyof ConstraintsForm>(key: K, value: ConstraintsForm[K]) =>
    onChange({ ...form, [key]: value });

  return (
    <>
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
          error={errors.startDate}
          onChange={(iso) => onChange(withStartDate(form, iso))}
        />
        <DateField
          label="Date de retour"
          value={form.endDate || null}
          placeholder={form.startDate ? 'Choisir une date' : 'Choisis d’abord le départ'}
          minimumDate={form.startDate ? parseIsoDate(form.startDate) : new Date()}
          maximumDate={
            form.startDate ? parseIsoDate(addDays(form.startDate, MAX_TRIP_DAYS - 1)) : undefined
          }
          error={errors.endDate}
          onChange={(iso) => set('endDate', iso)}
        />
        {days > 0 && (
          <Text variant="caption" className="px-1">
            {pluralize(days, 'jour')} · {pluralize(days - 1, 'nuit')}
          </Text>
        )}
      </View>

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
        <Text variant="caption">Hébergement, repas et visites, sans le transport. Facultatif.</Text>
        {/* A warning only: the swipe still starts with this budget. */}
        {advice && <Notice message={budgetAdviceMessage(advice)} className="mt-1.5" />}
      </View>
    </>
  );
}

/** Step 2: how many travel, their ages and the pace. */
function TravelersFields({
  form,
  onChange,
  errors,
}: FieldsProps & Pick<ConstraintsStepProps, 'errors'>) {
  return (
    <>
      <NumberStepper
        label="Voyageurs"
        icon={UsersThreeIcon}
        value={form.numberOfPeople}
        min={TRAVELERS_RANGE.min}
        max={TRAVELERS_RANGE.max}
        format={(count) => pluralize(count, 'voyageur')}
        onChange={(count) => onChange(withTravelerCount(form, count))}
      />

      <View className="gap-2.5">
        <Text variant="label">Âge des voyageurs</Text>
        <View className="flex-row flex-wrap gap-2.5">
          {form.ages.map((age, index) => (
            <TextField
              // Travelers have no identity of their own: their position is their key.
              key={index}
              variant="filled"
              label={`Voyageur ${index + 1}`}
              aria-label={`Âge du voyageur ${index + 1}`}
              suffix="ans"
              value={age}
              keyboardType="number-pad"
              maxLength={3}
              onChangeText={(value) => onChange(withAge(form, index, value))}
              className="min-w-[30%] flex-1"
            />
          ))}
        </View>
        {errors.ages && (
          <Text variant="caption" tone="brand">
            {errors.ages}
          </Text>
        )}
      </View>

      <ChoiceCards
        label="Rythme souhaité"
        glyph="dots"
        options={INTENSITY_OPTIONS}
        value={form.intensity}
        onChange={(intensity) => onChange({ ...form, intensity })}
      />
    </>
  );
}

const LISTS: ConstraintList[] = ['dietary', 'medical'];

/** Step 3, signed-in users only: diet and health, all optional. */
function DetailsFields({ form, onChange }: FieldsProps) {
  return (
    <>
      {LISTS.map((list) => {
        const group = CONSTRAINT_GROUPS[list];
        const customField = `${list}Custom` as const;
        return (
          <View key={list} className="gap-3">
            <Text variant="label">{group.title}</Text>
            <View className="flex-row flex-wrap gap-2">
              {group.options.map((option) => {
                const selected = form[list].includes(option.id);
                return (
                  <Chip
                    key={option.id}
                    label={option.label}
                    selected={selected}
                    // Same-size icons: the chip keeps its width when toggled.
                    icon={selected ? CheckIcon : PlusIcon}
                    onPress={() => onChange(withToggled(form, list, option.id))}
                  />
                );
              })}
            </View>
            <TextField
              label={group.customLabel}
              placeholder={group.customPlaceholder}
              value={form[customField]}
              maxLength={200}
              onChangeText={(value) => onChange({ ...form, [customField]: value })}
            />
          </View>
        );
      })}
    </>
  );
}
