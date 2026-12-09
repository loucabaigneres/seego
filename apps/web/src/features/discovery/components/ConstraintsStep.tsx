import { useId, type ReactNode } from 'react'
import { DatePicker } from '@/components/DatePicker'
import { FIELD_CLASS } from '@/components/formStyles'
import {
  addDays,
  type ConstraintsErrors,
  type ConstraintsForm,
  DEPARTURE_OPTIONS,
  MAX_STAY_DAYS,
  type PickableDestinations,
  shownDuration,
  withCountry,
  withStartDate,
} from '../lib/constraints'

interface ConstraintsStepProps {
  value: ConstraintsForm
  onChange: (value: ConstraintsForm) => void
  /** Shown once the user tried to start. */
  errors: ConstraintsErrors
  onStart: () => void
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

function ClearButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="text-xs font-semibold text-brand underline underline-offset-2 hover:brightness-110"
    >
      Effacer
    </button>
  )
}

/**
 * Questions asked before the swipe: when, how long, how much and from where. Every answer is
 * optional; the cities they rule out are never shown.
 */
export function ConstraintsStep({
  value,
  onChange,
  errors,
  onStart,
  isStarting,
  errorMessage,
  destinations,
}: ConstraintsStepProps) {
  const countryId = useId()
  const cityId = useId()
  const cities = destinations.data.find((entry) => entry.country === value.country)?.cities ?? []
  const durationId = useId()
  const budgetId = useId()
  const hasBothDates = !!value.startDate && !!value.endDate
  const set = <K extends keyof ConstraintsForm>(key: K, next: ConstraintsForm[K]) =>
    onChange({ ...value, [key]: next })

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
        <h1 className="font-display text-3xl font-normal text-ink">Avant de swiper</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Quelques repères pour ne te montrer que des villes possibles. Tout est facultatif.
        </p>

        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Pays"
              hint="Sans pays, tes swipes trouvent la destination."
              htmlFor={countryId}
            >
              <select
                id={countryId}
                value={value.country ?? ''}
                disabled={destinations.isLoading || destinations.hasFailed}
                onChange={(e) => onChange(withCountry(value, e.target.value || null))}
                className={`${FIELD_CLASS} cursor-pointer disabled:cursor-not-allowed disabled:text-ink-muted`}
              >
                <option value="">
                  {destinations.isLoading ? 'Chargement…' : 'Je ne sais pas encore'}
                </option>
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
            <Field
              label="Ville"
              hint="Avec une ville, tu ne swipes que ses lieux."
              htmlFor={cityId}
            >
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
            <Field
              label="Date de départ"
              action={
                value.startDate && (
                  <ClearButton
                    label="Effacer les dates"
                    onClick={() => onChange({ ...value, startDate: '', endDate: '' })}
                  />
                )
              }
            >
              <DatePicker
                value={value.startDate}
                onChange={(iso) => onChange(withStartDate(value, iso))}
              />
            </Field>
            <Field
              label="Date de retour"
              error={errors.endDate}
              action={
                value.endDate && (
                  <ClearButton label="Effacer la date de retour" onClick={() => set('endDate', '')} />
                )
              }
            >
              <DatePicker
                // Remounted with the departure: the calendar opens on its month.
                key={value.startDate || 'no-start'}
                value={value.endDate}
                onChange={(iso) => set('endDate', iso)}
                min={value.startDate || undefined}
                max={value.startDate ? addDays(value.startDate, MAX_STAY_DAYS - 1) : undefined}
                placeholder={value.startDate ? 'Choisis une date' : 'Choisis d’abord le départ'}
                invalid={!!errors.endDate}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Durée du séjour"
              hint={hasBothDates ? 'D’après tes dates.' : 'Si tu ne connais pas encore tes dates.'}
              error={errors.durationDays}
              htmlFor={durationId}
            >
              <div className="relative">
                <input
                  id={durationId}
                  type="text"
                  inputMode="numeric"
                  placeholder="4"
                  value={shownDuration(value)}
                  disabled={hasBothDates}
                  aria-invalid={!!errors.durationDays}
                  onChange={(e) => set('durationDays', e.target.value)}
                  className={`${FIELD_CLASS} pr-16 disabled:text-ink-muted ${errors.durationDays ? 'border-brand' : ''}`}
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-muted">
                  jours
                </span>
              </div>
            </Field>
            <Field
              label="Ton budget sur place"
              hint="Par personne : hébergement, repas et visites, sans le transport."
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

          <fieldset>
            <legend className="text-sm font-bold text-ink">D’où pars-tu ?</legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {DEPARTURE_OPTIONS.map((option) => {
                const isSelected = option.value === value.departure
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => set('departure', isSelected ? null : option.value)}
                    className={`rounded-full border px-3.5 py-2 text-sm font-semibold transition active:scale-95 ${
                      isSelected
                        ? 'border-brand bg-brand text-accent'
                        : 'border-line-strong bg-background text-ink hover:border-brand'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </fieldset>
        </div>

        {errorMessage && (
          <p role="alert" className="mt-6 rounded-xl border border-brand/20 bg-background p-3 text-xs font-semibold text-brand">
            {errorMessage}
          </p>
        )}

        <div className="mt-8 flex items-center justify-end border-t border-line pt-4">
          <button
            type="submit"
            disabled={isStarting}
            className="rounded-2xl bg-cta px-6 py-3 text-sm font-bold text-ink shadow-lg shadow-cta/25 transition hover:brightness-105 active:scale-95 disabled:opacity-60"
          >
            {isStarting ? 'Préparation…' : 'Commencer à swiper'}
          </button>
        </div>
      </form>
    </div>
  )
}
