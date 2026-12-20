import { useId } from 'react'
import { useEntrance } from '@/hooks/useEntrance'
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll'
import { COUNTRY_FLAGS, relaxedSentence, undecidedSentence } from '../lib/recommendation'
import type { Destination, DestinationResult, LikedPlace, SaveState, SummaryState } from '../types'
import { ResultState } from './ResultState'
import { bookingLinkProps } from '@/lib/booking'

interface ResultOverlayProps {
  query: {
    data: DestinationResult | undefined
    isLoading: boolean
    isError: boolean
    refetch: () => unknown
  }
  selected: Destination | null
  summary: SummaryState
  onSelect: (cityId: number) => void
  onClose: () => void
  onRestart: () => void
  onSave: () => void
  saveState: SaveState
  /** "Pas cette ville": the selected city leaves the session. */
  onReject: () => void
  rejectState: SaveState
}

function flagged(country: string) {
  return COUNTRY_FLAGS[country] ? `${COUNTRY_FLAGS[country]} ${country}` : country
}

/** The destination found from the swipes, 2 alternatives, and the way to plan the trip. */
export function ResultOverlay({
  query,
  selected,
  summary,
  onSelect,
  onClose,
  onRestart,
  onSave,
  saveState,
  onReject,
  rejectState,
}: ResultOverlayProps) {
  const shown = useEntrance()
  const titleId = useId()
  const result = query.data
  const destinations = result?.destinations ?? []
  const isUndecided = result?.status === 'undecided'
  const isReady = (result?.status === 'ok' || isUndecided) && !!selected
  const isFirst = selected?.cityId === destinations[0]?.cityId

  useLockBodyScroll()

  const primaryButton =
    'rounded-full bg-brand px-6 py-3 text-sm font-semibold text-accent shadow-lg shadow-brand/25 transition hover:brightness-105 active:scale-95'

  return (
    <div
      className={`fixed inset-0 z-100 flex items-end justify-center bg-ink/55 backdrop-blur-[2px] transition-opacity duration-300 sm:items-center sm:p-6 ${
        shown ? 'opacity-100' : 'opacity-0'
      }`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[92dvh] w-full max-w-120 flex-col overflow-hidden rounded-t-[28px] bg-background shadow-2xl transition-transform duration-300 ease-out sm:max-h-[90vh] sm:rounded-[28px]"
        style={{ transform: shown ? 'translateY(0)' : 'translateY(48px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          autoFocus
          aria-label="Fermer"
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-ink/55 text-ink-inverse outline-none backdrop-blur-md transition hover:bg-ink/70 focus-visible:ring-2 focus-visible:ring-white/80 active:scale-90"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        </button>

        {query.isLoading ? (
          <ResultState titleId={titleId} title="On cherche ta destination…" subtitle="Analyse de tes coups de cœur en cours.">
            <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand border-t-transparent" aria-hidden />
          </ResultState>
        ) : query.isError ? (
          <ResultState
            titleId={titleId}
            title="Le calcul n'a pas abouti"
            subtitle="Vérifie ta connexion puis réessaie."
            action={
              <button type="button" onClick={() => query.refetch()} className={primaryButton}>
                Réessayer
              </button>
            }
          >
            <span className="h-2 w-2" aria-hidden />
          </ResultState>
        ) : !isReady || !selected ? (
          <ResultState
            titleId={titleId}
            title="Encore quelques swipes"
            subtitle="Like quelques lieux de plus pour qu'on cerne tes envies."
            action={
              <button type="button" onClick={onClose} className={primaryButton}>
                Continuer à swiper
              </button>
            }
          >
            <span className="h-2 w-2" aria-hidden />
          </ResultState>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-none">
              <div className="relative h-64 bg-ink sm:h-72">
                {selected.heroImage && (
                  <img src={selected.heroImage} alt="" className="h-full w-full object-cover" />
                )}
                <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-ink/85 via-ink/25 to-ink/20" />
                <div className="pointer-events-none absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-background/70 sm:hidden" />
                <div className="absolute inset-x-0 bottom-0 p-6">
                  <span className="inline-flex items-center rounded-full bg-ink/55 px-3 py-1 text-xs font-semibold text-ink-inverse backdrop-blur-md">
                    {isUndecided ? 'Une piste' : isFirst ? 'Ta destination idéale' : 'Une autre piste'}
                  </span>
                  <h2 id={titleId} className="mt-2 text-5xl font-display font-normal leading-none text-ink-inverse">
                    {selected.city}
                  </h2>
                  <p className="mt-2 text-sm font-medium text-ink-inverse/85">{flagged(selected.country)}</p>
                </div>
              </div>

              <div className="space-y-6 px-5 pb-6 pt-5">
                {isUndecided && (
                  <p className="rounded-card border border-brand/15 bg-surface p-4 text-sm text-ink">
                    {undecidedSentence(result.toConfirm)}
                  </p>
                )}

                {destinations.length > 1 && (
                  <section>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      {isUndecided ? 'Tu hésites entre' : `Tes ${destinations.length} destinations`}
                    </h3>
                    <div role="radiogroup" aria-label="Choisis ta destination" className="mt-2.5 grid grid-cols-3 gap-2">
                      {destinations.map((destination, index) => {
                        const isSelected = destination.cityId === selected.cityId
                        return (
                          <button
                            key={destination.cityId}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            onClick={() => onSelect(destination.cityId)}
                            className={`rounded-2xl border px-3 py-2.5 text-left transition active:scale-95 ${
                              isSelected
                                ? 'border-brand bg-brand text-accent'
                                : 'border-line-strong bg-surface text-ink hover:border-brand'
                            }`}
                          >
                            <span className={`block text-[11px] font-semibold ${isSelected ? 'text-ink-inverse/80' : 'text-ink-muted'}`}>
                              {index === 0 && !isUndecided ? 'Le meilleur choix' : `Piste ${index + 1}`}
                            </span>
                            <span className="block truncate text-sm font-bold">{destination.city}</span>
                          </button>
                        )
                      })}
                    </div>
                  </section>
                )}

                <div className="flex flex-col items-end gap-1">
                  <button
                    type="button"
                    onClick={onReject}
                    disabled={rejectState.isPending}
                    className="rounded-full px-3 py-1 text-xs font-semibold text-ink-muted underline-offset-4 transition hover:text-brand hover:underline disabled:opacity-40"
                  >
                    {rejectState.isPending ? 'Un instant…' : `Pas ${selected.city}, merci`}
                  </button>
                  {rejectState.isError && (
                    <p role="alert" className="text-xs font-semibold text-brand">
                      Impossible pour le moment. Réessaie dans un instant.
                    </p>
                  )}
                </div>

                <section>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">Pourquoi {selected.city}</h3>
                  <SummaryText summary={summary} />
                </section>

                {selected.likedHere.length > 0 && (
                  <PlaceStrip title={`Tes coups de cœur à ${selected.city}`} places={selected.likedHere} />
                )}

                {selected.suggested.length > 0 && (
                  <PlaceStrip title="Aussi pour toi sur place" places={selected.suggested} />
                )}

                {relaxedSentence(result.relaxed) && (
                  <p className="rounded-card border border-brand/15 bg-surface p-4 text-sm text-ink-muted">
                    {relaxedSentence(result.relaxed)}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2 border-t border-line-strong/70 bg-background px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
              {saveState.isError && (
                <p role="alert" className="text-center text-xs font-semibold text-brand">
                  Impossible de créer ton voyage pour le moment. Réessaie dans un instant.
                </p>
              )}
              <button
                type="button"
                onClick={onSave}
                disabled={saveState.isPending}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-[15px] font-bold text-accent shadow-lg shadow-brand/25 transition hover:brightness-105 active:scale-[0.98] disabled:opacity-70"
              >
                {saveState.isPending ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-background border-t-transparent" aria-hidden />
                    Création du voyage…
                  </>
                ) : (
                  <>
                    Planifier mon voyage à {selected.city}
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-6-6 6 6-6 6" />
                    </svg>
                  </>
                )}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-11 rounded-2xl border border-line-strong bg-background text-sm font-semibold text-ink transition hover:border-ink active:scale-95"
                >
                  Continuer à swiper
                </button>
                <button
                  type="button"
                  onClick={onRestart}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-ink-muted transition hover:bg-background hover:text-ink active:scale-95"
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5" />
                  </svg>
                  Recommencer
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** The AI paragraph, a skeleton while it is written, or a way to ask for it again. */
function SummaryText({ summary }: { summary: SummaryState }) {
  if (summary.text) {
    return <p className="mt-2.5 text-[15px] leading-relaxed text-ink">{summary.text}</p>
  }
  if (summary.isError) {
    return (
      <p className="mt-2.5 text-sm text-ink-muted">
        Impossible d’écrire ce texte pour le moment.{' '}
        <button type="button" onClick={summary.retry} className="font-semibold text-brand underline">
          Réessayer
        </button>
      </p>
    )
  }
  return (
    <div className="mt-3 space-y-2.5" role="status" aria-label="Rédaction en cours">
      {['w-full', 'w-full', 'w-11/12', 'w-3/5'].map((width, index) => (
        <div key={index} className={`h-3.5 animate-pulse rounded-full bg-surface ${width}`} />
      ))}
    </div>
  )
}

/** A row of place cards, each opening the place's page. */
function PlaceStrip({ title, places }: { title: string; places: LikedPlace[] }) {
  return (
    <section>
      <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">{title}</h3>
      <ul className="mt-2.5 flex snap-x gap-3 overflow-x-auto rounded-card pb-1 scrollbar-none">
        {places.map((place) => (
          <li key={place.id} className="w-36 shrink-0 snap-start">
            <a
              {...bookingLinkProps(place, 'discovery_result')}
              className="group block overflow-hidden rounded-card border border-brand/15 bg-surface transition hover:border-brand"
            >
              <div className="h-24 overflow-hidden bg-surface">
                <img
                  src={place.mainMediaUrl}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
              </div>
              <div className="px-2.5 py-2">
                <p className="line-clamp-2 min-h-[2.2rem] text-xs font-semibold leading-snug text-ink">
                  {place.locationName}
                </p>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
