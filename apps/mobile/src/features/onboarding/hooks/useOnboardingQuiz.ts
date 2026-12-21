import { useMutation } from '@tanstack/react-query';
import { useReducer, useState } from 'react';

import { useHardwareBack } from '@/hooks/useHardwareBack';
import { track } from '@/lib/analytics';
import { useGuestId } from '@/lib/guest-id';
import { trpc } from '@/lib/trpc';

import {
  canContinue,
  currentQuestion,
  initialQuizState,
  isLastStep,
  QUIZ_QUESTIONS,
  quizProgress,
  quizReducer,
} from '../lib/quiz';

/** Time the progress bar takes to fill up to 100 % before the "analysing" screen shows. */
const COMPLETION_ANIMATION_MS = 400;
/** The "analysing" screen stays at least this long, even when the API answers at once. */
const MIN_ANALYSIS_MS = 4000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The 4-question quiz asked after "Avant de swiper" when no country was picked. It creates the
 * trip and hands it to `onSubmitted` (the swipe deck then starts on it). With `tripId` (a group
 * trip), the quiz fills that trip instead of creating one.
 */
export function useOnboardingQuiz(
  tripId: string | undefined,
  {
    isActive,
    onSubmitted,
    onExit,
  }: {
    /** Shown on screen: only then does Android's back button walk the questions. */
    isActive: boolean;
    onSubmitted: (tripId: string) => void;
    /** Back on the first question. */
    onExit: () => void;
  },
) {
  const [state, dispatch] = useReducer(quizReducer, initialQuizState);
  const guestId = useGuestId();
  const [isFinishing, setIsFinishing] = useState(false);

  const submission = useMutation(
    trpc.onboarding.submit.mutationOptions({
      onSuccess: () => track('onboarding_completed'),
      onError: (error) => track('onboarding_failed', { message: error.message }),
    }),
  );

  const isFirstStep = state.stepIndex === 0;

  const goBack = () => {
    if (isFinishing) return;
    if (isFirstStep) onExit();
    else dispatch({ type: 'back' });
  };

  // Android's back button walks the questions backwards, then back to "Avant de swiper".
  useHardwareBack(() => {
    if (!isActive) return false;
    goBack();
    return true;
  });

  const goForward = () => {
    track('onboarding_step_completed', {
      step: state.stepIndex + 1,
      total_steps: QUIZ_QUESTIONS.length,
      question: String(currentQuestion(state)),
    });
    if (!isLastStep(state)) {
      dispatch({ type: 'next' });
      return;
    }
    setIsFinishing(true);
    // shortcut: the timer is not cleared on unmount; leaving is blocked meanwhile (back buttons).
    setTimeout(() => {
      Promise.all([
        submission.mutateAsync({ ...state.answers, guestId, tripId }),
        wait(MIN_ANALYSIS_MS),
      ])
        .then(([{ tripId }]) => onSubmitted(tripId))
        .catch(() => setIsFinishing(false));
    }, COMPLETION_ANIMATION_MS);
  };

  const question = currentQuestion(state);

  return {
    question,
    selected: state.answers[question] as string[],
    answers: state.answers,
    toggle: (option: string) => dispatch({ type: 'toggle', question, option }),
    step: {
      current: state.stepIndex + 1,
      total: QUIZ_QUESTIONS.length,
      progress: isFinishing ? 1 : quizProgress(state),
    },
    canContinue: canContinue(state) && !isFinishing,
    isLastStep: isLastStep(state),
    goBack,
    goForward,
    // Success keeps the "analysing" screen until the minimum time is up and the deck opens.
    isSubmitting: submission.isPending || submission.isSuccess,
    /** The answers are saved: going back to "Avant de swiper" does not ask them again. */
    isSubmitted: submission.isSuccess,
    hasFailed: submission.isError,
  };
}
