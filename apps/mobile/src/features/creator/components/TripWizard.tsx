import { useEffect } from 'react';
import { View, type ScrollView } from 'react-native';
import { useAnimatedRef } from 'react-native-reanimated';

import type { RouterOutputs } from '@/lib/trpc';
import {
  Button,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  Notice,
  ProgressBar,
  Screen,
  Text,
} from '@/ui';
import { LockSimpleIcon, XIcon } from '@/ui/icons';

import { useCreatorTripDraft, type CreatorTripDraft } from '../hooks/useCreatorTripDraft';
import { useMediaUpload } from '../hooks/useMediaUpload';
import { leaveWizard, useTripWizard } from '../hooks/useTripWizard';
import { LAST_STEP, WIZARD_STEPS } from '../lib/wizard';
import { InfosStep } from './InfosStep';
import { ItineraryStep } from './ItineraryStep';
import { MediaStep } from './MediaStep';

/** Publishing wizard of a creator trip, opened on the step where the draft was left. */
export function TripWizard({ tripId }: { tripId: string }) {
  const draft = useCreatorTripDraft(tripId);
  const { data, isError, refetch } = draft.query;

  // Data first: a failed refresh must not close a form being filled.
  if (data) return <LoadedWizard trip={data} draft={draft} />;
  return (
    <Screen>
      <IconButton label="Fermer" icon={XIcon} onPress={leaveWizard} className="-ml-2.5" />
      {isError ? <ErrorState onRetry={() => void refetch()} /> : <LoadingState />}
    </Screen>
  );
}

function LoadedWizard({
  trip,
  draft,
}: {
  trip: RouterOutputs['creatorTrip']['get'];
  draft: CreatorTripDraft;
}) {
  // Here rather than in the media step: uploads go on, and can be retried, from any step.
  const upload = useMediaUpload(
    trip.id,
    {
      total: draft.media.length,
      videos: draft.media.filter((m) => m.type === 'video').length,
    },
    draft.refresh,
  );
  const wizard = useTripWizard(trip, draft, upload.items.length > 0);
  const { step } = wizard;
  // Lets the media grid scroll the page while a media is dragged to an edge.
  const scrollRef = useAnimatedRef<ScrollView>();
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [scrollRef, step]);

  const problem = wizard.refusal ?? draft.saveError;
  const stepLabel = `Étape ${step} sur ${WIZARD_STEPS.length} · ${WIZARD_STEPS[step - 1]}`;

  return (
    <Screen
      scroll
      scrollRef={scrollRef}
      contentClassName="gap-6"
      footer={
        <View className="gap-3 border-t border-line px-6 pb-2 pt-3">
          {problem && <Notice message={problem} />}
          <View className="flex-row gap-2.5">
            {step > 1 && (
              <Button
                label="Retour"
                variant="outline"
                disabled={draft.isSaving}
                onPress={wizard.back}
              />
            )}
            {step < LAST_STEP && (
              <Button
                label="Continuer"
                loading={draft.isSaving}
                onPress={wizard.next}
                className="flex-1"
              />
            )}
          </View>
        </View>
      }
    >
      <View className="gap-3">
        <View className="flex-row items-center justify-between gap-2">
          <IconButton label="Fermer" icon={XIcon} onPress={leaveWizard} className="-ml-2.5" />
          <Text variant="label" className="shrink" numberOfLines={1}>
            Nouveau voyage
          </Text>
          <Button
            label="Brouillon"
            accessibilityHint="Enregistre ton voyage et revient à l’espace créateur."
            variant="text"
            size="sm"
            disabled={draft.isSaving}
            onPress={wizard.saveAndLeave}
            className="px-0"
          />
        </View>
        <Text variant="caption">{stepLabel}</Text>
        <View
          role="progressbar"
          aria-label={stepLabel}
          aria-valuemin={0}
          aria-valuemax={WIZARD_STEPS.length}
          aria-valuenow={step}
        >
          <ProgressBar value={step / WIZARD_STEPS.length} className="h-1.5" />
        </View>
      </View>

      {step === 1 && <MediaStep draft={draft} upload={upload} scrollableRef={scrollRef} />}
      {step === 2 && (
        <InfosStep form={wizard.form} errors={wizard.errors} change={wizard.change} />
      )}
      {step === 3 && (
        <ItineraryStep
          tripId={trip.id}
          days={trip.days}
          isAddingDay={draft.isSaving}
          onAddDay={wizard.addDay}
          scrollableRef={scrollRef}
        />
      )}
      {/* Replaced by the free part and price step in T-950. */}
      {step === 4 && (
        <EmptyState
          icon={LockSimpleIcon}
          title="La partie offerte arrive bientôt"
          description="Ton brouillon est enregistré. Tu pourras bientôt choisir les jours offerts et publier ton voyage."
        />
      )}
    </Screen>
  );
}
