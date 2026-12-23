import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { trpc, type RouterOutputs } from '@/lib/trpc';
import { confirmDestructive } from '@/ui/confirm';

import { saveErrorMessage } from '../lib/errors';
import {
  emptyStop,
  isStopDirty,
  toStopForm,
  toStopInput,
  validateStop,
  type StopErrors,
  type StopForm,
  type TripStop,
} from '../lib/stopForm';
import { useMediaUpload } from './useMediaUpload';

export function leaveStop(tripId: string) {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: '/creator/trip/[tripId]', params: { tripId } });
}

/** The form of a stop, new or saved, with the upload of its photo. */
export function useStopForm(
  trip: RouterOutputs['creatorTrip']['get'],
  dayNumber: number,
  stop: TripStop | null,
) {
  const tripId = trip.id;
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries(trpc.creatorTrip.get.queryFilter({ tripId }));

  // The stop as it was opened: a refresh does not touch what is being typed.
  const [initial] = useState(() => (stop ? toStopForm(stop) : emptyStop(dayNumber)));
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<StopErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);

  const change = (next: Partial<StopForm>) => {
    setForm((current) => ({ ...current, ...next }));
    setErrors({});
    setRefusal(null);
  };

  const upload = useMediaUpload(
    tripId,
    { total: trip.media.length, videos: trip.media.filter((m) => m.type === 'video').length },
    async (mediaId) => {
      await refresh();
      change({ photoMediaId: mediaId });
    },
  );
  const isUploading = upload.items.some((item) => item.status !== 'error');

  const saving = useMutation(trpc.creatorTrip.itinerary.saveStop.mutationOptions());
  const removing = useMutation(trpc.creatorTrip.itinerary.removeStop.mutationOptions());
  const isBusy = saving.isPending || removing.isPending;

  // Covers « Annuler », Android's back button and the iOS back gesture.
  const allowLeaving = usePreventRemove(
    (isBusy || isUploading || isStopDirty(form, initial)) && !isLeaving,
    ({ repeat }) => {
      if (isBusy) return; // leaves by itself once done
      confirmDestructive({
        title: 'Quitter sans enregistrer ?',
        message: 'Tes modifications sur cette étape seront perdues.',
        confirmLabel: 'Quitter',
        cancelLabel: 'Continuer',
        onConfirm: () => {
          setIsLeaving(true);
          repeat();
        },
      });
    },
  );
  const finish = () => {
    void refresh();
    setIsLeaving(true);
    allowLeaving();
    leaveStop(tripId);
  };

  const failure = saving.error ?? removing.error;
  return {
    form,
    errors,
    change,
    upload,
    isUploading,
    isSaving: saving.isPending,
    isBusy,
    problem:
      refusal ??
      (failure ? saveErrorMessage(failure, 'Impossible d’enregistrer cette étape.') : null),
    save: () => {
      removing.reset();
      const input = toStopInput(form);
      if (!input) {
        setErrors(validateStop(form));
        return setRefusal('Il manque des infos : complète les champs signalés.');
      }
      if (isUploading) return setRefusal('Attends la fin de l’envoi de la photo.');
      saving.mutate(
        { tripId, stopId: stop?.id, ...input },
        {
          onSuccess: ({ name, isCatalogue }) => {
            if (isCatalogue && !form.isCatalogue)
              Alert.alert(
                'Lieu reconnu',
                `Ton lien mène à « ${name} », déjà sur Seego : l’étape reprend son nom et son adresse.`,
              );
            finish();
          },
        },
      );
    },
    remove: () => {
      if (!stop) return;
      confirmDestructive({
        title: 'Supprimer cette étape ?',
        message: `« ${stop.name} » sera retirée de ton voyage.`,
        confirmLabel: 'Supprimer',
        onConfirm: () => {
          saving.reset();
          removing.mutate({ tripId, stopId: stop.id }, { onSuccess: finish });
        },
      });
    },
  };
}
