import { useGuestId } from '@/hooks/useGuestId';
import { track } from '@/lib/analytics';
import { trpc } from '@/lib/trpc';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useReducer, useState } from 'react';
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
const COMPLETION_ANIMATION_MS = 600;

/** Time the "analysing" screen stays up before handing the trip over. */
const ANALYSIS_DELAY_MS = 1800;

/**
 * The 4-question quiz asked after "Avant de swiper" when no country was picked. It creates the
 * trip and hands it to `onSubmitted` (the swipe deck then starts on it). With `tripId` (a group
 * trip), the quiz fills that trip instead of creating one.
 */
export function useOnboardingQuiz(
  tripId: string | undefined,
  {
    onSubmitted,
    onExit,
  }: {
    onSubmitted: (tripId: string) => void;
    /** "Retour" on the first question. */
    onExit: () => void;
  },
) {
  const guestId = useGuestId();
  const [state, dispatch] = useReducer(quizReducer, initialQuizState);
  const [isFinishing, setIsFinishing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const submission = useMutation(
    trpc.onboarding.submit.mutationOptions({
      onSuccess: (data) => {
        track('onboarding_completed');
        setTimeout(() => onSubmitted(data.tripId), ANALYSIS_DELAY_MS);
      },
      onError: (err) => {
        track('onboarding_failed', { message: err.message });
        setIsFinishing(false);
        setIsAnalyzing(false);
        setErrorMessage(err.message || 'Une erreur est survenue lors du calcul.');
      },
    }),
  );

  // Let the bar reach 100 % before swapping to the analysing screen (cancelled on error).
  useEffect(() => {
    if (!isFinishing) return;
    const timer = setTimeout(() => setIsAnalyzing(true), COMPLETION_ANIMATION_MS);
    return () => clearTimeout(timer);
  }, [isFinishing]);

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
    setErrorMessage(null);
    setIsFinishing(true);
    submission.mutate({ ...state.answers, guestId, tripId });
  };

  const question = currentQuestion(state);

  return {
    question,
    selected: state.answers[question] as string[],
    toggle: (option: string) => dispatch({ type: 'toggle', question, option }),
    step: {
      current: state.stepIndex + 1,
      total: QUIZ_QUESTIONS.length,
      progress: isFinishing ? 1 : quizProgress(state),
    },
    canContinue: canContinue(state) && !isFinishing,
    isLastStep: isLastStep(state),
    goBack: () => (state.stepIndex > 0 ? dispatch({ type: 'back' }) : onExit()),
    goForward,
    isAnalyzing,
    /** The answers are saved: going back to "Avant de swiper" does not ask them again. */
    isSubmitted: submission.isSuccess,
    errorMessage,
  };
}
