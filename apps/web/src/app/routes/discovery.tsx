import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { ConstraintsStep } from '@/features/discovery/components/ConstraintsStep'
import { DeckEnd } from '@/features/discovery/components/DeckEnd'
import { DeckError } from '@/features/discovery/components/DeckError'
import { DeckProgress } from '@/features/discovery/components/DeckProgress'
import { DetailActions } from '@/features/discovery/components/DetailActions'
import { DiscoveryCard } from '@/features/discovery/components/DiscoveryCard'
import { ResultOverlay } from '@/features/discovery/components/ResultOverlay'
import { SkeletonCard } from '@/features/discovery/components/SkeletonCard'
import { SwipeActions } from '@/features/discovery/components/SwipeActions'
import { useDiscoveryDeck } from '@/features/discovery/hooks/useDiscoveryDeck'
import { AnalyzingView } from '@/features/onboarding/components/AnalyzingView'
import { QuizCard } from '@/features/onboarding/components/QuizCard'
import { useOnboardingQuiz } from '@/features/onboarding/hooks/useOnboardingQuiz'
import { PlaceDetailSheet } from '@/components/PlaceDetailSheet'
import { seo } from '@/lib/seo'

const discoverySearchSchema = z.object({
  /** A group trip to find the destination of. Without it, the trip is created on the way. */
  tripId: z.string().optional(),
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
  component: DiscoveryPage,
})

/**
 * "Créer mon voyage": "Avant de swiper" first, then the quiz only when no country was picked
 * (the swipe has the whole catalogue to search), then the deck.
 */
function DiscoveryPage() {
  const { tripId } = Route.useSearch()
  const deck = useDiscoveryDeck(tripId)
  const [isInQuiz, setIsInQuiz] = useState(false)
  const quiz = useOnboardingQuiz(tripId, {
    onSubmitted: (createdTripId) => {
      setIsInQuiz(false)
      deck.startSession(createdTripId)
    },
    // "Retour" on the first question goes back to "Avant de swiper", answers kept.
    onExit: () => setIsInQuiz(false),
  })
  const needsQuiz = deck.needsQuiz && !quiz.isSubmitted

  if (!deck.hasStarted) {
    // From the last answer until the first cards; a failed start shows its error on the form.
    if (quiz.isAnalyzing && !deck.startError) return <AnalyzingView />

    if (isInQuiz) return <QuizCard quiz={quiz} />

    return (
      <div className="h-[calc(100dvh-61px)] w-full">
        <ConstraintsStep
          value={deck.form}
          onChange={deck.setForm}
          errors={deck.formErrors}
          destinations={deck.destinations}
          step={deck.formStep}
          onStart={() => {
            if (!deck.formStep.isLast) deck.nextFormStep()
            else if (!needsQuiz) deck.startSession()
            else if (deck.checkForm()) setIsInQuiz(true)
          }}
          startLabel={!deck.formStep.isLast ? 'Suivant' : needsQuiz ? 'Continuer' : 'Commencer à swiper'}
          onBack={deck.formStep.index > 0 ? deck.previousFormStep : undefined}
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

        {deck.rejectedCity && (
          <p role="status" className="mt-3 rounded-xl border border-brand/15 bg-surface px-3 py-2 text-center text-xs text-ink">
            C'est noté, plus de {deck.rejectedCity}. Swipe encore un peu pour qu'une autre destination se dessine.
          </p>
        )}

        {/* ── Card stack ── */}
        <div className="relative mt-4 min-h-0 flex-1">
          {deck.isWaitingForCards && <SkeletonCard />}
          {deck.cardsFailed && <DeckError onRetry={deck.retryCards} />}
          {deck.noMoreCards && (
            <DeckEnd
              canShowResult={deck.likes > 0}
              onShowResult={deck.triggerResult}
              onRestart={deck.restart}
              onEditCriteria={deck.editCriteria}
            />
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
        {deck.topItem?.city && !deck.isCityPicked && (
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
          superLikeStamp={deck.superLikeStamp}
          onSkip={() => deck.commitSwipe(false)}
          onDetails={() => deck.topItem && deck.openDetail(deck.topItem)}
          onSuperLike={() => deck.commitSwipe(true, true)}
          onLike={() => deck.commitSwipe(true)}
        />
      </div>

      {deck.detail && (
        <PlaceDetailSheet
          place={{ ...deck.detail, name: deck.detail.locationName }}
          onClose={deck.closeDetail}
          footer={
            <DetailActions
              onLike={() => {
                deck.closeDetail()
                deck.commitSwipe(true)
              }}
              onSkip={() => {
                deck.closeDetail()
                deck.commitSwipe(false)
              }}
            />
          }
        />
      )}
      {deck.showResult && (
        <ResultOverlay
          query={deck.resultQuery}
          selected={deck.selected}
          summary={deck.summary}
          onSelect={deck.selectCity}
          onClose={deck.closeResult}
          onRestart={deck.restart}
          onSave={deck.saveTrip}
          saveState={deck.saveState}
          onReject={deck.rejectDestination}
          rejectState={deck.rejectState}
        />
      )}
    </div>
  )
}
