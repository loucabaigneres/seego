import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ConstraintsStep } from '@/features/discovery/components/ConstraintsStep';
import { SwipeSession } from '@/features/discovery/components/SwipeSession';
import { useDiscoverySession } from '@/features/discovery/hooks/useDiscoverySession';
import { AnalyzingView } from '@/features/onboarding/components/AnalyzingView';
import { QuizScreen } from '@/features/onboarding/components/QuizScreen';
import { useOnboardingQuiz } from '@/features/onboarding/hooks/useOnboardingQuiz';
import { answerLabels } from '@/features/onboarding/questions';
import { Screen } from '@/ui';

/**
 * "Créer mon voyage": "Avant de swiper" first, then the quiz only when no country was picked
 * (the swipe has the whole catalogue to search), then the deck of the session they start.
 * `tripId` is a group trip to find the destination of; without it, the trip is created on the way.
 */
export default function DiscoveryScreen() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  const discovery = useDiscoverySession(tripId);
  const [isInQuiz, setIsInQuiz] = useState(false);
  const quiz = useOnboardingQuiz(tripId, {
    isActive: isInQuiz,
    onSubmitted: (createdTripId) => {
      setIsInQuiz(false);
      discovery.start(createdTripId);
    },
    // Back on the first question goes back to "Avant de swiper", answers kept.
    onExit: () => setIsInQuiz(false),
  });
  const needsQuiz = discovery.needsQuiz && !quiz.isSubmitted;

  if (!discovery.session) {
    // From the last answer until the first cards; a failed start shows its error on the form.
    if (quiz.isSubmitting && !discovery.startFailed) {
      return <AnalyzingView answers={answerLabels(quiz.answers)} />;
    }

    if (isInQuiz) return <QuizScreen quiz={quiz} />;

    return (
      <ConstraintsStep
        form={discovery.form}
        onChange={discovery.setForm}
        errors={discovery.errors}
        destinations={discovery.destinations}
        step={discovery.formStep}
        onStart={() => {
          if (!discovery.formStep.isLast) discovery.nextFormStep();
          else if (!needsQuiz) discovery.start();
          else if (discovery.checkForm()) setIsInQuiz(true);
        }}
        startLabel={
          !discovery.formStep.isLast ? 'Suivant' : needsQuiz ? 'Continuer' : 'Commencer à swiper'
        }
        onBack={discovery.formStep.index > 0 ? discovery.previousFormStep : undefined}
        isStarting={discovery.isStarting}
        startFailed={discovery.startFailed}
      />
    );
  }

  return (
    <Screen contentClassName="gap-5 pt-3 pb-4">
      {/* Keyed by session: a new session starts from a fresh deck and a closed result. */}
      <SwipeSession
        key={discovery.session.sessionId}
        session={discovery.session}
        onRestart={discovery.restart}
        canVeto={!discovery.isCityPicked}
      />
    </Screen>
  );
}
