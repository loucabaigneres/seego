import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { ConstraintsStep } from '@/features/discovery/components/ConstraintsStep'
import { DeckEnd } from '@/features/discovery/components/DeckEnd'
import { DeckProgress } from '@/features/discovery/components/DeckProgress'
import { DetailSheet } from '@/features/discovery/components/DetailSheet'
import { DiscoveryCard } from '@/features/discovery/components/DiscoveryCard'
import { ResultOverlay } from '@/features/discovery/components/ResultOverlay'
import { SkeletonCard } from '@/features/discovery/components/SkeletonCard'
import { SwipeActions } from '@/features/discovery/components/SwipeActions'
import { useDiscoveryDeck } from '@/features/discovery/hooks/useDiscoveryDeck'
import { seo } from '@/lib/seo'

const discoverySearchSchema = z.object({
  tripId: z.string().optional(),
  /** Picked on the home page: the swipe stays in this country, or this city. */
  country: z.string().optional(),
  cityId: z.number().int().optional(),
})

export const Route = createFileRoute('/discovery')({
  head: () =>
    seo({
      title: 'Découvre des lieux à swiper',
      description:
        'Hôtels, activités et restaurants : like ce qui te plaît et Seego en déduit la destination qui te correspond.',
      path: '/discovery',
    }),
  validateSearch: (search: Record<string, unknown>) => discoverySearchSchema.parse(search),
  beforeLoad: ({ search }) => {
    if (!search.tripId) {
      throw redirect({ to: '/onboarding' })
    }
  },
  component: DiscoveryPage,
})

function DiscoveryPage() {
  const { tripId, country, cityId } = Route.useSearch()
  // `beforeLoad` redirects without a trip.
  const deck = useDiscoveryDeck(tripId!, { country: country ?? null, cityId: cityId ?? null })

  if (!deck.hasStarted) {
    return (
      <div className="h-[calc(100dvh-61px)] w-full">
        <ConstraintsStep
          value={deck.form}
          onChange={deck.setForm}
          errors={deck.formErrors}
          scopeLabel={deck.scopeLabel}
          onStart={deck.startSession}
          isStarting={deck.isStarting}
          errorMessage={deck.startError}
        />
      </div>
    )
  }

  return (
    <div className="flex h-[calc(100dvh-61px)] w-full justify-center overflow-hidden bg-background px-4 pb-4 pt-3 md:pb-6 md:pt-5">
      <div className="flex h-full w-full max-w-105 flex-col">
        <DeckProgress progress={deck.progress} canShowResult={deck.likes > 0} onShowResult={deck.triggerResult} />

        {/* ── Card stack ── */}
        <div className="relative mt-4 min-h-0 flex-1">
          {deck.isWaitingForCards && <SkeletonCard />}
          {deck.noMoreCards && (
            <DeckEnd canShowResult={deck.likes > 0} onShowResult={deck.triggerResult} onRestart={deck.restart} />
          )}

          {deck.stack
            .map((item, i) => (
              <DiscoveryCard
                key={item.id}
                item={item}
                index={i}
                photoIndex={deck.photoIndex}
                drag={deck.drag}
                leaving={deck.leaving}
                pointerHandlers={deck.pointerHandlers}
              />
            ))
            .reverse()}
        </div>

        {/* No "not this city" when the user picked the city themself. */}
        {deck.topItem?.city && cityId === undefined && (
          <button
            type="button"
            onClick={deck.vetoTopCity}
            disabled={!!deck.leaving}
            className="mx-auto mt-3 rounded-full px-3 py-1 text-xs font-semibold text-ink-muted underline-offset-4 transition hover:text-brand hover:underline disabled:opacity-40"
          >
            Pas {deck.topItem.city}, merci
          </button>
        )}

        <SwipeActions
          disabled={!deck.topItem || !!deck.leaving}
          skipStamp={deck.skipStamp}
          likeStamp={deck.likeStamp}
          onSkip={() => deck.commitSwipe(false)}
          onDetails={() => deck.topItem && deck.openDetail(deck.topItem)}
          onLike={() => deck.commitSwipe(true)}
        />
      </div>

      {deck.detail && (
        <DetailSheet
          item={deck.detail}
          onClose={deck.closeDetail}
          onLike={() => {
            deck.closeDetail()
            deck.commitSwipe(true)
          }}
          onSkip={() => {
            deck.closeDetail()
            deck.commitSwipe(false)
          }}
        />
      )}
      {deck.showResult && (
        <ResultOverlay
          query={deck.resultQuery}
          selected={deck.selected}
          onSelect={deck.selectCity}
          likes={deck.likes}
          skips={deck.skips}
          onClose={deck.closeResult}
          onRestart={deck.restart}
          onSave={deck.saveTrip}
          saveState={deck.saveState}
        />
      )}
    </div>
  )
}
