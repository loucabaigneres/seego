import { useId, type ReactNode } from 'react'
import { DatePicker } from '@/components/DatePicker'
import { FIELD_CLASS } from '@/components/formStyles'
import { OptionTile } from '@/components/OptionTile'
import { ProgressBar } from '@/components/ProgressBar'
import {
  DIETARY_OPTIONS,
  INTENSITY_OPTIONS,
  MAX_TRAVELERS,
  MAX_TRIP_DAYS,
  MEDICAL_OPTIONS,
} from '@/config/travelers'
import {
  addDays,
  budgetAdvice,
  budgetAdviceMessage,
  type ConstraintsErrors,
  type ConstraintsForm,
  type FormStep,
  type PickableDestinations,
  stayDays,
  withAge,
  withCountry,
  withStartDate,
  withToggled,
  withTravelerCount,
} from '../lib/constraints'

interface ConstraintsStepProps {
  value: ConstraintsForm
  onChange: (value: ConstraintsForm) => void
  /** Shown once the user tried to start. */
  errors: ConstraintsErrors
  /** The step shown, its position and how many there are (2 for guests, 3 otherwise). */
  step: { key: FormStep; index: number; count: number }
  /** "Suivant", then "Continuer" when the quiz comes next, "Commencer à swiper" otherwise. */
  onStart: () => void
  startLabel: string
  /** Back to the previous step; absent on the first one. */
  onBack?: () => void
  isStarting: boolean
  errorMessage: string | null
  /** The countries and cities that can be picked. */
  destinations: {
    data: PickableDestinations
    isLoading: boolean
    hasFailed: boolean
    retry: () => void
  }
}

function Field({
  label,
  hint,
  error,
  htmlFor,
  action,
  children,
}: {
  label: string
  hint?: string
  error?: string
  htmlFor?: string
  /** Shown at the right of the label ("Effacer"). */
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-sm font-bold text-ink">
          {label}
        </label>
        {action}
      </div>
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
      <div className="mt-2">{children}</div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-semibold text-brand">
          {error}
        </p>
      )}
    </div>
  )
}

const STEP_COPY: Record<FormStep, { title: string; subtitle: string }> = {
  trip: {
    title: 'Avant de swiper',
    subtitle: 'Tes dates, et si tu veux un pays et un budget : on ne te montre que des villes possibles.',
  },
  travelers: {
    title: 'Qui part ?',
    subtitle: 'Les voyageurs et ton rythme. Les réponses par défaut te vont ? Passe à la suite.',
  },
  details: {
    title: 'Les derniers détails',
    subtitle: 'Tout est facultatif : dis-nous seulement ce qui compte pour toi.',
  },
}

/**
 * Questions asked before the swipe, in steps: where, when and how much (the cities they rule out
 * are never shown), who travels and at what pace, then diet and health. The itinerary is built
 * from these answers once the destination is found.
 */
export function ConstraintsStep({
  value,
  onChange,
  errors,
  step,
  onStart,
  startLabel,
  onBack,
  isStarting,
  errorMessage,
  destinations,
}: ConstraintsStepProps) {
  const copy = STEP_COPY[step.key]

  return (
    <div className="flex h-full w-full justify-center overflow-y-auto bg-background px-4 py-8">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          onStart()
        }}
        className="h-fit w-full max-w-xl rounded-card border border-brand/15 bg-surface p-6 sm:p-8"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-display text-3xl font-normal text-ink">{copy.title}</h1>
          <span className="shrink-0 text-sm font-medium text-ink-muted">
            Étape {step.index + 1} sur {step.count}
          </span>
        </div>
        <div className="mt-4">
          <ProgressBar value={step.index / step.count} />
        </div>
        <p className="mt-4 text-sm text-ink-muted">{copy.subtitle}</p>

        <div key={step.key} className="mt-6 animate-in fade-in slide-in-from-right-4 duration-300">
          {step.key === 'trip' && (
            <TripFields value={value} onChange={onChange} errors={errors} destinations={destinations} />
          )}
          {step.key === 'travelers' && (
            <TravelersFields value={value} onChange={onChange} errors={errors} />
          )}
          {/* Guests are not asked about health (no account, no consent): the swipe cannot rule out what does not suit them. */}
          {step.key === 'travelers' && step.index === step.count - 1 && (
            <p className="mt-6 text-xs text-ink-muted">
              Connecte-toi pour exclure les activités qui ne te sont pas adaptées (grossesse, mobilité réduite, vertige…).
            </p>
          )}
          {step.key === 'details' && <DetailsFields value={value} onChange={onChange} />}
        </div>

        {errorMessage && (
          <p role="alert" className="mt-6 rounded-xl border border-brand/20 bg-background p-3 text-xs font-semibold text-brand">
            {errorMessage}
          </p>
        )}

        <div className="mt-8 flex items-center justify-between border-t border-line pt-4">
          <button
            type="button"
            onClick={onBack}
            className={`rounded-lg px-4 py-3 text-sm font-medium text-ink-muted transition hover:bg-background ${onBack ? '' : 'invisible'}`}
          >
            Retour
          </button>
          <button
            type="submit"
            disabled={isStarting}
            className="rounded-2xl bg-cta px-6 py-3 text-sm font-bold text-ink shadow-lg shadow-cta/25 transition hover:brightness-105 active:scale-95 disabled:opacity-60"
          >
            {isStarting ? 'Préparation…' : startLabel}
          </button>
        </div>
      </form>
    </div>
  )
}

type FieldsProps = Pick<ConstraintsStepProps, 'value' | 'onChange'>

/** Step 1: the country or city, the dates (required) and the budget. */
function TripFields({
  value,
  onChange,
  errors,
  destinations,
}: FieldsProps & Pick<ConstraintsStepProps, 'errors' | 'destinations'>) {
  const countryId = useId()
  const cityId = useId()
  const budgetId = useId()
  const cities = destinations.data.find((entry) => entry.country === value.country)?.cities ?? []
  const advice = budgetAdvice(value, destinations.data)
  const days =
    value.startDate && value.endDate && value.endDate >= value.startDate
      ? stayDays(value.startDate, value.endDate)
      : 0
  const set = <K extends keyof ConstraintsForm>(key: K, next: ConstraintsForm[K]) =>
    onChange({ ...value, [key]: next })

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pays" hint="Sans pays, tes swipes trouvent la destination." htmlFor={countryId}>
          <select
            id={countryId}
            value={value.country ?? ''}
            disabled={destinations.isLoading || destinations.hasFailed}
            onChange={(e) => onChange(withCountry(value, e.target.value || null))}
            className={`${FIELD_CLASS} cursor-pointer disabled:cursor-not-allowed disabled:text-ink-muted`}
          >
            <option value="">{destinations.isLoading ? 'Chargement…' : 'Je ne sais pas encore'}</option>
            {destinations.data.map((entry) => (
              <option key={entry.country} value={entry.country}>
                {entry.country}
              </option>
            ))}
          </select>
          {destinations.hasFailed && (
            <p role="alert" className="mt-1.5 text-xs font-semibold text-brand">
              Impossible de charger les pays.{' '}
              <button type="button" onClick={destinations.retry} className="underline">
                Réessayer
              </button>
            </p>
          )}
        </Field>
        <Field label="Ville" hint="Avec une ville, tu ne swipes que ses lieux." htmlFor={cityId}>
          <select
            id={cityId}
            value={value.cityId ?? ''}
            disabled={!value.country}
            onChange={(e) => set('cityId', e.target.value ? Number(e.target.value) : null)}
            className={`${FIELD_CLASS} cursor-pointer disabled:cursor-not-allowed disabled:text-ink-muted`}
          >
            <option value="">{value.country ? 'Toutes les villes' : 'Choisis d’abord un pays'}</option>
            {cities.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date de départ" error={errors.startDate}>
          <DatePicker
            value={value.startDate}
            onChange={(iso) => onChange(withStartDate(value, iso))}
            invalid={!!errors.startDate}
          />
        </Field>
        <Field label="Date de retour" error={errors.endDate}>
          <DatePicker
            // Remounted with the departure: the calendar opens on its month.
            key={value.startDate || 'no-start'}
            value={value.endDate}
            onChange={(iso) => set('endDate', iso)}
            min={value.startDate || undefined}
            max={value.startDate ? addDays(value.startDate, MAX_TRIP_DAYS - 1) : undefined}
            placeholder={value.startDate ? 'Choisis une date' : 'Choisis d’abord le départ'}
            invalid={!!errors.endDate}
          />
          {/* Under the field, not above: both date fields stay aligned. */}
          {days > 0 && (
            <p className="mt-1.5 text-xs text-ink-muted">
              {days} jour{days > 1 ? 's' : ''} sur place
            </p>
          )}
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Ton budget sur place"
          hint="Par personne, sans le transport. Facultatif."
          error={errors.budgetEur}
          htmlFor={budgetId}
        >
          <div className="relative">
            <input
              id={budgetId}
              type="text"
              inputMode="numeric"
              placeholder="600"
              value={value.budgetEur}
              aria-invalid={!!errors.budgetEur}
              onChange={(e) => set('budgetEur', e.target.value)}
              className={`${FIELD_CLASS} pr-10 ${errors.budgetEur ? 'border-brand' : ''}`}
            />
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-muted">
              €
            </span>
          </div>
        </Field>
      </div>

      {/* A warning only: the swipe still starts with this budget. */}
      {advice && (
        <p role="status" className="rounded-xl border border-brand/20 bg-background p-3 text-xs font-semibold text-brand">
          {budgetAdviceMessage(advice)}
        </p>
      )}
    </div>
  )
}

const STEPPER_BUTTON =
  'flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-lg text-brand transition hover:bg-accent disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent'

/** Step 2: how many travel, their ages and the pace. */
function TravelersFields({ value, onChange, errors }: FieldsProps & Pick<ConstraintsStepProps, 'errors'>) {
  const countLabelId = useId()
  const ageId = useId()

  return (
    <div className="space-y-6">
      <div className="sm:w-1/2 sm:pr-2">
        <p id={countLabelId} className="text-sm font-bold text-ink">
          Nombre de voyageurs
        </p>
        <div
          role="group"
          aria-labelledby={countLabelId}
          className="mt-2 flex items-center justify-between rounded-xl border border-line-strong bg-background p-1.5"
        >
          <button
            type="button"
            aria-label="Retirer un voyageur"
            disabled={value.numberOfPeople <= 1}
            onClick={() => onChange(withTravelerCount(value, value.numberOfPeople - 1))}
            className={STEPPER_BUTTON}
          >
            −
          </button>
          <span className="text-base font-semibold text-ink" aria-live="polite">
            {value.numberOfPeople}
          </span>
          <button
            type="button"
            aria-label="Ajouter un voyageur"
            disabled={value.numberOfPeople >= MAX_TRAVELERS}
            onClick={() => onChange(withTravelerCount(value, value.numberOfPeople + 1))}
            className={STEPPER_BUTTON}
          >
            +
          </button>
        </div>
      </div>

      <fieldset>
        <legend className="text-sm font-bold text-ink">Âge des voyageurs</legend>
        <div className="mt-2 grid grid-cols-3 gap-3 md:grid-cols-4">
          {value.ages.map((age, index) => (
            // Travelers have no identity of their own: their position is their key.
            <div key={index}>
              <label htmlFor={`${ageId}-${index}`} className="mb-1 block text-xs text-ink-muted">
                Voyageur {index + 1}
              </label>
              <input
                id={`${ageId}-${index}`}
                type="text"
                inputMode="numeric"
                maxLength={3}
                value={age}
                aria-invalid={!!errors.ages}
                onChange={(e) => onChange(withAge(value, index, e.target.value))}
                className={FIELD_CLASS}
              />
            </div>
          ))}
        </div>
        {errors.ages && (
          <p role="alert" className="mt-1.5 text-xs font-semibold text-brand">
            {errors.ages}
          </p>
        )}
      </fieldset>

      <fieldset>
        <legend className="text-sm font-bold text-ink">Rythme souhaité</legend>
        <div role="radiogroup" aria-label="Rythme souhaité" className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {INTENSITY_OPTIONS.map((option) => (
            <OptionTile
              key={option.id}
              role="radio"
              title={option.title}
              description={option.description}
              selected={value.intensity === option.id}
              onToggle={() => onChange({ ...value, intensity: option.id })}
            />
          ))}
        </div>
      </fieldset>
    </div>
  )
}

const DETAIL_GROUPS = [
  {
    list: 'dietary',
    custom: 'dietaryCustom',
    title: 'Restrictions alimentaires',
    options: DIETARY_OPTIONS,
    placeholder: 'Autre chose à préciser ? (Ex. : allergie aux arachides)',
  },
  {
    list: 'medical',
    custom: 'medicalCustom',
    title: 'Conditions médicales',
    options: MEDICAL_OPTIONS,
    placeholder: 'Un besoin spécifique ? (Ex. : problèmes de dos)',
  },
] as const

/** Step 3, signed-in users only: diet and health, all optional. */
function DetailsFields({ value, onChange }: FieldsProps) {
  return (
    <div className="space-y-8">
      {DETAIL_GROUPS.map((group, index) => (
        // The separator is on a wrapper: on a fieldset, the border runs through the legend.
        <div key={group.list} className={index > 0 ? 'border-t border-line pt-6' : undefined}>
          <fieldset>
            <legend className="text-sm font-bold text-ink">{group.title}</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {group.options.map((option) => {
                const selected = value[group.list].includes(option.id)
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChange(withToggled(value, group.list, option.id))}
                    className={`cursor-pointer rounded-full border px-4 py-2 text-sm transition ${
                      selected
                        ? 'border-brand bg-brand text-accent'
                        : 'border-line-strong bg-background text-ink-secondary hover:border-brand'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
            <input
              type="text"
              aria-label={group.placeholder}
              placeholder={group.placeholder}
              maxLength={200}
              value={value[group.custom]}
              onChange={(e) => onChange({ ...value, [group.custom]: e.target.value })}
              className={`${FIELD_CLASS} mt-3`}
            />
          </fieldset>
        </div>
      ))}
    </div>
  )
}
