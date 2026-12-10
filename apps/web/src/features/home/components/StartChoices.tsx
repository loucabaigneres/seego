interface StartChoicesProps {
  onStart: () => void;
}

/**
 * The way to start a trip, set on top of the hero photo: a short quiz, then the questions before
 * the swipe, where a country or a city can still be picked.
 */
export function StartChoices({ onStart }: StartChoicesProps) {
  return (
    <div className="mt-8 flex">
      <button
        type="button"
        onClick={onStart}
        className="flex min-h-14 cursor-pointer flex-col items-start rounded-card bg-cta px-6 py-4 text-left text-ink transition hover:brightness-105 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-inverse"
      >
        <span className="text-base font-bold">Créer mon voyage</span>
        <span className="mt-0.5 text-xs text-ink/85">4 questions pour cibler tes envies</span>
      </button>
    </div>
  );
}
