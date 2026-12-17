/** Shown when the next cards could not be loaded: the swipes already made are kept. */
export function DeckError({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-card border border-brand/15 bg-surface px-8 text-center"
    >
      <p className="text-lg font-bold text-ink">Impossible de charger la suite</p>
      <p className="text-sm text-ink-muted">Vérifie ta connexion et réessaie : tes swipes sont gardés.</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 rounded-full bg-brand px-6 py-3 text-sm font-semibold text-accent shadow-lg shadow-brand/25 transition active:scale-95"
      >
        Réessayer
      </button>
    </div>
  )
}
