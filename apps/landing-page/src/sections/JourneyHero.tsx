import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Minus, Plus } from 'lucide-react';
import { AnimatePresence, motion, useInView } from 'motion/react';
import { useI18n } from '../i18n/context';
import { track } from '../lib/analytics';
import { DESTINATIONS, formatCoords } from './destinations';
import type { GlobeHandle } from './JourneyGlobe';
import { Cross, LineReveal, ScrambleText } from './ui';

// three.js loads in its own chunk, the HUD renders right away.
const JourneyGlobe = lazy(() => import('./JourneyGlobe'));

const EASE_OUT = [0.16, 1, 0.3, 1] as const;
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * One-screen section: an interactive 3D globe of every Seego destination (drag to spin,
 * pinch or buttons to zoom, tap a city), framed like a Lusion hero with a mono HUD around it.
 * The panel shows the tapped city, or the whole catalogue when none is selected.
 */
export function JourneyHero() {
  const { t } = useI18n();
  const globeRef = useRef<GlobeHandle>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  // three.js and the 50m map weigh ~390 kB: only fetch them once the section is near the screen.
  const frameRef = useRef<HTMLDivElement>(null);
  const nearScreen = useInView(frameRef, { once: true, margin: '300px 0px 300px 0px' });

  const city = selected === null ? null : DESTINATIONS[selected];
  const labels = useMemo(() => DESTINATIONS.map((d) => t.journey.cities[d.id]), [t]);

  const cta = (
    <motion.a
      href="#embarquement"
      onClick={() => track('hero_cta_clicked')}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.35 }}
      className="pointer-events-auto mt-5 inline-flex items-center gap-2 rounded-full bg-cta px-5 py-3 text-sm font-bold text-ink shadow-lg shadow-cta/30 transition hover:brightness-110 sm:mt-6"
    >
      {t.journey.cta}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </motion.a>
  );

  return (
    <section id="voyage" data-pinned className="relative h-svh min-h-[36rem]">
      <div className="h-full px-3 pb-3 pt-[4.5rem] sm:px-4 sm:pb-4">
        <div className="relative h-full overflow-hidden text-ink">
          {/* Globe: right two-thirds on desktop, top of the frame on mobile. The mask fades its
              top and bottom edges so the zoomed-in globe is not cut by a hard line. */}
          <div
            ref={frameRef}
            className="absolute inset-x-0 top-8 h-[46%] sm:h-[54%] lg:inset-y-0 lg:left-[36%] lg:top-0 lg:h-full"
          >
            {!failed && nearScreen && (
              <Suspense fallback={null}>
                <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]">
                  <JourneyGlobe
                    ref={globeRef}
                    labels={labels}
                    label={t.journey.globeLabel}
                    selected={selected}
                    onSelect={setSelected}
                    onError={() => setFailed(true)}
                  />
                </div>
              </Suspense>
            )}
            {!failed && (
              <div className="absolute bottom-2 right-2 z-10 flex flex-col gap-1.5 lg:bottom-6 lg:left-6 lg:right-auto">
                {[
                  { label: t.journey.zoomIn, Icon: Plus, factor: 1 / 1.4 },
                  { label: t.journey.zoomOut, Icon: Minus, factor: 1.4 },
                ].map(({ label, Icon, factor }) => (
                  <button
                    key={label}
                    type="button"
                    aria-label={label}
                    title={label}
                    onClick={() => globeRef.current?.zoomBy(factor)}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-background/80 text-ink transition hover:border-ink"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Every destination as a button: the only way to pick a city without a pointer. Hidden
              until focused, then shown bottom-left of the frame (the globe is a canvas). */}
          <ul className="pointer-events-none absolute bottom-12 left-6 z-20">
            {DESTINATIONS.map((d, i) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => setSelected(i)}
                  className="sr-only focus-visible:not-sr-only focus-visible:pointer-events-auto focus-visible:rounded-full focus-visible:bg-ink focus-visible:px-4 focus-visible:py-2 focus-visible:text-sm focus-visible:font-bold focus-visible:text-ink-inverse"
                >
                  {t.journey.cities[d.id]}, {t.journey.countries[d.country]}
                </button>
              </li>
            ))}
          </ul>

          {/* Crop marks */}
          <Cross className="left-5 top-5 text-ink-muted" />
          <Cross className="right-5 top-5 text-ink-muted" />
          <Cross className="bottom-5 left-5 text-ink-muted" />
          <Cross className="bottom-5 right-5 text-ink-muted" />

          {/* HUD corners */}
          <div className="pointer-events-none absolute inset-x-10 top-5 flex justify-between tabular-nums text-[0.6rem] font-bold uppercase tracking-[0.25em] text-ink-muted">
            <span>
              Seego<span className="hidden sm:inline"> // {t.journey.logbook}</span>
            </span>
            <span>
              {t.journey.destinations}{' '}
              {selected !== null && (
                <>
                  <ScrambleText text={pad(selected + 1)} /> /{' '}
                </>
              )}
              {pad(DESTINATIONS.length)}
            </span>
          </div>

          {/* Selected city, or the whole catalogue */}
          <div className="pointer-events-none absolute inset-x-6 top-[56%] z-10 sm:inset-x-10 sm:top-auto sm:bottom-20 lg:bottom-auto lg:top-1/2 lg:max-w-[40%] lg:-translate-y-1/2">
            <AnimatePresence mode="wait">
              <motion.div
                key={city?.id ?? 'all'}
                exit={{ opacity: 0, y: -24 }}
                transition={{ duration: 0.35, ease: EASE_OUT }}
              >
                <p className="tabular-nums text-[0.65rem] font-bold uppercase tracking-[0.25em] text-ink-muted">
                  {city
                    ? t.journey.countries[city.country]
                    : `${DESTINATIONS.length} ${t.journey.kicker}`}
                </p>
                <h2 className="mt-3 font-display text-[clamp(2.5rem,7vw,7rem)] font-normal leading-[0.9] tracking-tight">
                  <LineReveal
                    trigger={city ? 'mount' : 'view'}
                    lines={city ? [t.journey.cities[city.id]] : t.journey.title}
                  />
                </h2>
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.2 }}
                  className="mt-3 max-w-sm text-sm text-ink-muted sm:mt-4 sm:text-base"
                >
                  {city ? (
                    <>
                      <ScrambleText
                        text={formatCoords(city, t.journey.west)}
                        className="block tabular-nums text-[0.7rem] font-bold uppercase tracking-[0.2em]"
                      />
                      <button
                        type="button"
                        onClick={() => setSelected(null)}
                        className="pointer-events-auto mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-ink underline-offset-4 hover:underline"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        {t.journey.back}
                      </button>
                    </>
                  ) : (
                    <p className="hidden sm:block">{t.journey.tagline}</p>
                  )}
                </motion.div>
                {cta}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Bottom HUD: how to use the globe */}
          <div className="pointer-events-none absolute inset-x-10 bottom-5 hidden tabular-nums text-[0.6rem] font-bold uppercase tracking-[0.25em] text-ink-muted sm:block lg:left-[36%] lg:text-center">
            <span className="pointer-coarse:hidden">{t.journey.hintDesktop}</span>
            <span className="hidden pointer-coarse:inline">{t.journey.hint}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
