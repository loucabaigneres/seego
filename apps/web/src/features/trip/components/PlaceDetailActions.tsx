/** "Fermer" / "Changer" under the detail sheet of a planned place. */
export function PlaceDetailActions({ onClose, onReplace }: { onClose: () => void; onReplace: () => void }) {
  return (
    <>
      <button
        type="button"
        onClick={onClose}
        className="flex h-13 cursor-pointer items-center justify-center rounded-2xl border border-line-strong bg-background py-3.5 text-sm font-semibold text-ink transition hover:border-brand hover:text-brand active:scale-95"
      >
        Fermer
      </button>
      <button
        type="button"
        onClick={onReplace}
        className="flex h-13 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-brand py-3.5 text-sm font-semibold text-accent transition hover:brightness-105 active:scale-95"
      >
        <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h13l-3-3M20 17H7l3 3" />
        </svg>
        Changer
      </button>
    </>
  )
}
