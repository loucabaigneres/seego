import { useMemo } from 'react'
import {
  BUDGET_OPTIONS,
  type ChoiceOption,
  type Constraints,
  DEPARTURE_OPTIONS,
  DURATION_OPTIONS,
  toggleConstraint,
  upcomingMonths,
} from '../lib/constraints'

interface ConstraintsStepProps {
  value: Constraints
  onChange: (value: Constraints) => void
  onStart: () => void
  isStarting: boolean
  errorMessage: string | null
}

function ChoiceGroup<T extends string | number>({
  label,
  hint,
  options,
  selected,
  onSelect,
}: {
  label: string
  hint?: string
  options: ChoiceOption<T>[]
  selected: T | null
  onSelect: (value: T) => void
}) {
  return (
    <fieldset>
      <legend className="text-sm font-bold text-ink">{label}</legend>
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {options.map((option) => {
          const isSelected = option.value === selected
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(option.value)}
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
  )
}

/**
 * Questions asked before the swipe: when, how long, how much and from where. Every answer is
 * optional; the cities they rule out are never shown.
 */
export function ConstraintsStep({ value, onChange, onStart, isStarting, errorMessage }: ConstraintsStepProps) {
  const months = useMemo(() => upcomingMonths(new Date()), [])
  const set = <K extends keyof Constraints>(key: K) => (option: NonNullable<Constraints[K]>) =>
    onChange(toggleConstraint(value, key, option))

  return (
    <div className="flex h-full w-full justify-center overflow-y-auto bg-background px-4 py-8">
      <div className="h-fit w-full max-w-xl rounded-card border border-brand/15 bg-surface p-6 sm:p-8">
        <h1 className="font-display text-3xl font-normal text-ink">Avant de swiper</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Quelques repères pour ne te montrer que des villes possibles. Tout est facultatif.
        </p>

        <div className="mt-6 space-y-6">
          <ChoiceGroup label="Quand pars-tu ?" options={months} selected={value.month} onSelect={set('month')} />
          <ChoiceGroup
            label="Combien de temps ?"
            options={DURATION_OPTIONS}
            selected={value.durationDays}
            onSelect={set('durationDays')}
          />
          <ChoiceGroup
            label="Ton budget sur place"
            hint="Par personne, hébergement, repas et visites, sans le transport."
            options={BUDGET_OPTIONS}
            selected={value.budgetEur}
            onSelect={set('budgetEur')}
          />
          <ChoiceGroup
            label="D’où pars-tu ?"
            options={DEPARTURE_OPTIONS}
            selected={value.departure}
            onSelect={set('departure')}
          />
        </div>

        {errorMessage && (
          <p role="alert" className="mt-6 rounded-xl border border-brand/20 bg-background p-3 text-xs font-semibold text-brand">
            {errorMessage}
          </p>
        )}

        <div className="mt-8 flex items-center justify-end border-t border-line pt-4">
          <button
            type="button"
            onClick={onStart}
            disabled={isStarting}
            className="rounded-2xl bg-cta px-6 py-3 text-sm font-bold text-ink shadow-lg shadow-cta/25 transition hover:brightness-105 active:scale-95 disabled:opacity-60"
          >
            {isStarting ? 'Préparation…' : 'Commencer à swiper'}
          </button>
        </div>
      </div>
    </div>
  )
}
