import type { useDestinationPicker } from '../hooks/useDestinationPicker';

interface StartChoicesProps {
  onGuide: () => void;
  picker: ReturnType<typeof useDestinationPicker>;
}

const SELECT_CLASS =
  'min-h-11 w-full cursor-pointer rounded-xl border border-ink-inverse/50 bg-ink/40 px-3 text-sm text-ink-inverse outline-none transition focus-visible:border-ink-inverse disabled:cursor-not-allowed disabled:opacity-60';
// Option lists are drawn by the browser on a light background.
const OPTION_CLASS = 'bg-background text-ink';

/**
 * The two ways to start a trip, set on top of the hero photo: a short quiz, or a country (and a
 * city of it) the user already has in mind.
 */
export function StartChoices({ onGuide, picker }: StartChoicesProps) {
  return (
    <div className="mt-8 flex flex-col gap-3 lg:flex-row lg:items-stretch">
      <button
        type="button"
        onClick={onGuide}
        className="flex min-h-14 cursor-pointer flex-col items-start justify-center rounded-card bg-cta px-6 py-4 text-left text-ink transition hover:brightness-105 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-inverse"
      >
        <span className="text-base font-bold">Guide-moi</span>
        <span className="mt-0.5 text-xs text-ink/85">4 questions pour cibler tes envies</span>
      </button>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          picker.start();
        }}
        aria-label="J’ai une destination en tête"
        className="flex flex-col gap-2.5 rounded-card border border-ink-inverse/60 bg-ink/55 px-5 py-4 text-ink-inverse backdrop-blur-md"
      >
        <div>
          <p className="text-base font-bold">J’ai une destination en tête</p>
          <p className="mt-0.5 text-xs text-ink-inverse">
            Choisis un pays, ou une ville : tu ne swiperas que là.
          </p>
        </div>

        {picker.hasFailed ? (
          <p role="alert" className="text-xs">
            Impossible de charger les destinations.{' '}
            <button type="button" onClick={picker.retry} className="font-semibold underline">
              Réessayer
            </button>
          </p>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              aria-label="Pays"
              value={picker.country}
              disabled={picker.isLoading}
              onChange={(e) => picker.selectCountry(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="" className={OPTION_CLASS}>
                {picker.isLoading ? 'Chargement…' : 'Choisis un pays'}
              </option>
              {picker.countries.map((entry) => (
                <option key={entry.country} value={entry.country} className={OPTION_CLASS}>
                  {entry.country}
                </option>
              ))}
            </select>
            <select
              aria-label="Ville (facultatif)"
              value={picker.cityId ?? ''}
              disabled={!picker.country}
              onChange={(e) => picker.selectCity(e.target.value ? Number(e.target.value) : null)}
              className={SELECT_CLASS}
            >
              <option value="" className={OPTION_CLASS}>
                {picker.country ? 'Toutes les villes' : 'Ville (facultatif)'}
              </option>
              {picker.cities.map((city) => (
                <option key={city.id} value={city.id} className={OPTION_CLASS}>
                  {city.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!picker.country || picker.isStarting}
              className="min-h-11 shrink-0 cursor-pointer rounded-xl bg-background px-5 text-sm font-bold text-brand transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {picker.isStarting ? 'Préparation…' : 'Swiper'}
            </button>
          </div>
        )}

        {picker.startFailed && (
          <p role="alert" className="text-xs">
            Impossible de lancer le swipe pour le moment. Réessaie dans un instant.
          </p>
        )}
      </form>
    </div>
  );
}
