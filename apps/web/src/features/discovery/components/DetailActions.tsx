/** The "Passer" and "J’adore" buttons under the detail sheet of a swipe deck place. */
export function DetailActions({ onSkip, onLike }: { onSkip: () => void; onLike: () => void }) {
  return (
    <>
      <button
        type="button"
        onClick={onSkip}
        className="flex h-13 items-center justify-center gap-2 rounded-2xl border border-line-strong bg-background py-3.5 text-sm font-semibold text-ink transition hover:border-brand hover:text-brand active:scale-95"
      >
        <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
        </svg>
        Passer
      </button>
      <button
        type="button"
        onClick={onLike}
        className="flex h-13 items-center justify-center gap-2 rounded-2xl bg-brand py-3.5 text-sm font-semibold text-accent shadow-lg shadow-brand/25 transition hover:brightness-105 active:scale-95"
      >
        <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
        J'adore
      </button>
    </>
  )
}
