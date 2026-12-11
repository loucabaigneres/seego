import { ScrollView, View } from 'react-native';

import { pluralize } from '@/domain/date';
import { Button, Notice, Screen, StepHeader, Text } from '@/ui';

import type { useOnboardingQuiz } from '../hooks/useOnboardingQuiz';
import { QuestionStep } from './QuestionStep';

/** The quiz, one question at a time. Back on the first question leaves it. */
export function QuizScreen({ quiz }: { quiz: ReturnType<typeof useOnboardingQuiz> }) {
  return (
    <Screen contentClassName="gap-6 px-0 pb-2 pt-2">
      <StepHeader
        label={`Question ${quiz.step.current} sur ${quiz.step.total}`}
        backLabel="Revenir à la question précédente"
        progress={quiz.step.progress}
        onBack={quiz.goBack}
        className="px-4"
      />

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-6 pb-6"
        showsVerticalScrollIndicator={false}
      >
        {/* `key` restarts the entrance animation on each question. */}
        <QuestionStep
          key={quiz.question}
          question={quiz.question}
          selected={quiz.selected}
          onToggle={quiz.toggle}
        />
      </ScrollView>

      <View className="gap-3 px-6">
        {quiz.hasFailed && (
          <Notice message="Impossible d’enregistrer tes réponses pour le moment. Vérifie ta connexion et réessaie." />
        )}
        <Text variant="caption" className="text-center text-[13px] leading-[18px]">
          {`Plusieurs choix possibles · ${pluralize(quiz.selected.length, 'sélectionné')}`}
        </Text>
        <Button
          label={quiz.isLastStep ? 'Découvrir mes destinations' : 'Continuer'}
          variant={quiz.isLastStep ? 'cta' : 'primary'}
          disabled={!quiz.canContinue}
          onPress={quiz.goForward}
        />
      </View>
    </Screen>
  );
}
