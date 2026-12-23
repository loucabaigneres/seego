import { router, usePreventRemove } from 'expo-router';
import { useState } from 'react';

import { useHardwareBack } from '@/hooks/useHardwareBack';
import type { RouterOutputs } from '@/lib/trpc';
import { confirmDestructive } from '@/ui/confirm';

import {
  isDirty,
  toForm,
  toInput,
  validateInfos,
  type TripInfosErrors,
  type TripInfosForm,
} from '../lib/tripInfos';
import { LAST_STEP, leaveWarning } from '../lib/wizard';
import type { CreatorTripDraft } from './useCreatorTripDraft';

export function leaveWizard() {
  if (router.canGoBack()) router.back();
  else router.replace('/creator');
}

/** Steps of the publishing wizard and the infos typed, kept from one step to the other. */
export function useTripWizard(
  trip: RouterOutputs['creatorTrip']['get'],
  draft: CreatorTripDraft,
  /** Media still on their way, or failed: they are only listed while the wizard is open. */
  hasUploads: boolean,
) {
  const [step, setStep] = useState(Math.min(trip.draftStep, LAST_STEP));
  const [form, setForm] = useState(() => toForm(trip));
  const [saved, setSaved] = useState(form);
  const [errors, setErrors] = useState<TripInfosErrors>({});
  /** Why « Continuer » did nothing. */
  const [refusal, setRefusal] = useState<string | null>(null);

  const [isLeaving, setIsLeaving] = useState(false);

  const confirmLeaving = (message: string, onConfirm: () => void) =>
    confirmDestructive({
      title: 'Quitter maintenant ?',
      message,
      confirmLabel: 'Quitter',
      cancelLabel: 'Continuer',
      onConfirm,
    });

  // Covers « Fermer », Android's back button and the iOS back gesture.
  const warning = leaveWarning(isDirty(form, saved), hasUploads);
  const allowLeaving = usePreventRemove(warning !== null && !isLeaving, ({ repeat }) => {
    if (!warning) return;
    confirmLeaving(warning, () => {
      setIsLeaving(true);
      repeat();
    });
  });

  const goTo = (next: number) => {
    setRefusal(null);
    setStep(next);
  };

  const save = (draftStep: number, onSaved: () => void, infos = form) => {
    setRefusal(null);
    draft.save({ draftStep, infos: toInput(infos) }, () => {
      setSaved(infos);
      onSaved();
    });
  };

  // Android's back button walks the steps backwards.
  useHardwareBack(() => {
    if (draft.isSaving) return true; // the save moves to another step, or leaves, once done
    if (step === 1) return false;
    goTo(step - 1);
    return true;
  });

  return {
    step,
    form,
    errors,
    refusal,
    change: (change: Partial<TripInfosForm>) => {
      setForm((current) => ({ ...current, ...change }));
      setErrors((current) => {
        const next = { ...current };
        for (const key of Object.keys(change)) delete next[key as keyof TripInfosForm];
        return next;
      });
    },
    addDay: () => {
      const longer = { ...form, durationDays: form.durationDays + 1 };
      save(step, () => setForm(longer), longer);
    },
    back: () => goTo(step - 1),
    next: () => {
      if (step === 1 && draft.media.length === 0)
        return setRefusal('Ajoute au moins une photo ou une vidéo, et attends la fin de l’envoi.');
      if (step === 2) {
        const found = validateInfos(form);
        setErrors(found);
        if (Object.keys(found).length > 0)
          return setRefusal('Il manque des infos : complète les champs signalés.');
      }
      if (step === 3 && trip.days.every((day) => day.stops.length === 0))
        return setRefusal('Ajoute au moins une étape à ton voyage.');
      save(step + 1, () => goTo(step + 1));
    },
    /** « Brouillon »: saves as is, complete or not, then leaves. */
    saveAndLeave: () => {
      const run = () =>
        save(step, () => {
          setIsLeaving(true);
          allowLeaving();
          leaveWizard();
        });
      const uploadWarning = leaveWarning(false, hasUploads);
      if (uploadWarning) confirmLeaving(uploadWarning, run);
      else run();
    },
  };
}

export type TripWizardState = ReturnType<typeof useTripWizard>;
