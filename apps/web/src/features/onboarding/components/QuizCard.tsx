import type { useOnboardingQuiz } from '../hooks/useOnboardingQuiz';
import { QuestionStep } from './QuestionStep';
import { QuizFooter } from './QuizFooter';
import { QuizHeader } from './QuizHeader';

/** The quiz, one question at a time. "Retour" on the first question leaves it. */
export function QuizCard({ quiz }: { quiz: ReturnType<typeof useOnboardingQuiz> }) {
  return (
    <div className="min-h-[calc(100vh-65px)] bg-background px-4 py-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-xl rounded-card bg-surface p-6 sm:p-8 border border-brand/15">
        <QuizHeader current={quiz.step.current} total={quiz.step.total} progress={quiz.step.progress} />

        {quiz.errorMessage && (
          <div className="mb-4 rounded-xl bg-surface p-3 text-xs font-semibold text-brand border border-brand/20">
            {quiz.errorMessage}
          </div>
        )}

        <QuestionStep question={quiz.question} selected={quiz.selected} onToggle={quiz.toggle} />

        <QuizFooter
          canGoBack
          canContinue={quiz.canContinue}
          isLastStep={quiz.isLastStep}
          onBack={quiz.goBack}
          onForward={quiz.goForward}
        />
      </div>
    </div>
  );
}
