import { progressLabel } from '../lib/recommendation'
import type { SessionProgress } from '../types'

interface DeckProgressProps {
  progress: SessionProgress | null
  canShowResult: boolean
  onShowResult: () => void
}

/** How sure the model is of the destination, and the "Ma destination" shortcut. */
export function DeckProgress({ progress, canShowResult, onShowResult }: DeckProgressProps) {
  const value = progress?.value ?? 0
  const ready = progress?.ready ?? false
  const percent = Math.round(value * 100)

  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <span className="text-xs font-semibold text-ink">{progressLabel(value, ready)}</span>
        <div
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface"
          role="progressbar"
          aria-label="Recherche de ta destination"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div
            className="h-full rounded-full bg-cta transition-[width] duration-500"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
      <button
        type="button"
        onClick={onShowResult}
        disabled={!canShowResult}
        className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
          ready
            ? 'bg-brand text-accent shadow-lg shadow-brand/25'
            : 'border border-line-strong bg-background text-ink hover:border-brand'
        }`}
      >
        <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path strokeLinejoin="round" d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
        </svg>
        Ma destination
      </button>
    </div>
  )
}
