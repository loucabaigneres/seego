import { useState } from 'react';
import { View } from 'react-native';

import type { RouterOutputs } from '@/lib/trpc';
import {
  Button,
  Chip,
  DateField,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  Notice,
  Screen,
  SelectField,
  Text,
  TextField,
} from '@/ui';
import { ArrowLeftIcon, MapPinIcon, TrashIcon } from '@/ui/icons';

import { useCreatorTripDraft } from '../hooks/useCreatorTripDraft';
import { leaveStop, useStopForm } from '../hooks/useStopForm';
import { dayLabel } from '../lib/itinerary';
import {
  changeType,
  durationOptions,
  featureOptions,
  pickAddress,
  removeLink,
  STOP_MAX_LENGTH,
  toggleStopFeature,
  type TripStop,
} from '../lib/stopForm';
import { digitsOnly } from '../lib/tripInfos';
import { AddressField } from './AddressField';
import { STOP_TYPES } from './stop-types';
import { StopLinks } from './StopLinks';
import { StopPhotoField } from './StopPhotoField';
import { StopTypePicker } from './StopTypePicker';

/** « 3b · Ajouter une étape »: a new stop of a day, or a saved one with `stopId`. */
export function StopScreen({
  tripId,
  dayNumber,
  stopId,
}: {
  tripId: string;
  dayNumber: number;
  stopId?: string;
}) {
  const { data, isError, refetch } = useCreatorTripDraft(tripId).query;
  const found = stopId
    ? data?.days.flatMap((day) => day.stops).find(({ id }) => id === stopId)
    : null;
  // Kept once opened: deleting it must not swap the screen while it closes.
  const [opened, setOpened] = useState(found);
  if (opened === undefined && found) setOpened(found);
  const stop = opened ?? found;

  if (data && stop !== undefined)
    return <LoadedStop trip={data} dayNumber={dayNumber} stop={stop} />;
  return (
    <Screen>
      <IconButton
        label="Retour"
        icon={ArrowLeftIcon}
        onPress={() => leaveStop(tripId)}
        className="-ml-2.5"
      />
      {data ? (
        <EmptyState
          icon={MapPinIcon}
          title="Cette étape n’existe plus"
          description="Reviens à l’itinéraire pour voir tes étapes."
        />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : (
        <LoadingState />
      )}
    </Screen>
  );
}

function LoadedStop({
  trip,
  dayNumber,
  stop,
}: {
  trip: RouterOutputs['creatorTrip']['get'];
  dayNumber: number;
  stop: TripStop | null;
}) {
  const { form, errors, change, upload, ...actions } = useStopForm(trip, dayNumber, stop);
  const day = trip.days.find((d) => d.dayNumber === dayNumber) ?? { dayNumber, title: null };

  return (
    <Screen
      scroll
      contentClassName="gap-6"
      footer={
        <View className="gap-3 border-t border-line px-6 pb-2 pt-3">
          {actions.problem && <Notice message={actions.problem} />}
          <View className="flex-row gap-2.5">
            <Button
              label="Annuler"
              variant="outline"
              disabled={actions.isBusy}
              onPress={() => leaveStop(trip.id)}
            />
            <Button
              label={stop ? 'Enregistrer' : 'Ajouter l’étape'}
              loading={actions.isSaving}
              disabled={actions.isBusy}
              onPress={actions.save}
              className="flex-1"
            />
          </View>
        </View>
      }
    >
      <View className="flex-row items-center justify-between gap-2">
        <IconButton
          label="Retour à l’itinéraire"
          icon={ArrowLeftIcon}
          onPress={() => leaveStop(trip.id)}
          className="-ml-2.5"
        />
        <Text variant="label" className="shrink" numberOfLines={1}>
          {dayLabel(day)}
        </Text>
        {stop ? (
          <IconButton
            label="Supprimer l’étape"
            icon={TrashIcon}
            disabled={actions.isBusy}
            onPress={actions.remove}
            className="-mr-2.5"
          />
        ) : (
          <View className="w-9" />
        )}
      </View>

      <View className="gap-2">
        <Text variant="title" role="heading">
          {stop ? 'Modifie ton étape' : 'Ajoute une étape, ton adresse'}
        </Text>
        <Text tone="muted">
          Un lieu que tu as testé : un resto, un hôtel, une plage, un point de vue.
        </Text>
      </View>

      <StopTypePicker
        value={form.type}
        error={errors.type}
        onChange={(type) => change(changeType(form, type))}
      />

      {stop && trip.days.length > 1 && (
        <SelectField
          label="Jour"
          placeholder="Choisir un jour"
          value={form.dayNumber}
          options={trip.days.map((d) => ({ value: d.dayNumber, label: dayLabel(d) }))}
          onChange={(next) => change({ dayNumber: next })}
        />
      )}

      <AddressField
        location={form.location}
        error={errors.location}
        disabled={form.isCatalogue}
        onPick={(found) => change(pickAddress(form, found))}
      />
      <TextField
        label="Nom du lieu"
        placeholder="Pizzeria Sorbillo"
        value={form.name}
        error={errors.name}
        editable={!form.isCatalogue}
        maxLength={STOP_MAX_LENGTH.name}
        onChangeText={(name) => change({ name })}
      />
      {form.isCatalogue && (
        <Text variant="caption">
          Ce lieu est déjà sur Seego : son nom et son adresse viennent de sa fiche. Retire le lien
          pour les modifier.
        </Text>
      )}

      {form.type && (
        <View className="gap-3">
          <View className="gap-1">
            <Text variant="label">{STOP_TYPES[form.type].featuresTitle}</Text>
            <Text variant="caption">
              Visible par les voyageurs sur la page du voyage, même avant l’achat.
            </Text>
          </View>
          <View className="flex-row flex-wrap gap-2">
            {featureOptions(form.type).map(({ id, label }) => (
              <Chip
                key={id}
                label={label}
                selected={form.features.includes(id)}
                onPress={() => change({ features: toggleStopFeature(form, id) })}
              />
            ))}
          </View>
        </View>
      )}

      <View className="flex-row gap-3">
        <DateField
          mode="time"
          label="Heure"
          placeholder="Libre"
          value={form.startTime}
          onChange={(startTime) => change({ startTime })}
          onClear={() => change({ startTime: null })}
          className="flex-1"
        />
        <SelectField
          label="Durée"
          placeholder="Non précisée"
          value={form.durationMin}
          options={durationOptions(form.durationMin)}
          onChange={(minutes) => change({ durationMin: minutes || null })}
          className="flex-1"
        />
      </View>
      <TextField
        label="Prix indicatif (facultatif)"
        placeholder="10"
        suffix="€ / pers."
        keyboardType="number-pad"
        maxLength={STOP_MAX_LENGTH.price}
        value={form.price}
        onChangeText={(text) => change({ price: digitsOnly(text) })}
      />

      <StopLinks
        links={form.links}
        onChange={(links) => change({ links })}
        onRemove={(url) => change(removeLink(form, url))}
      />

      <TextField
        label="Ton conseil (facultatif)"
        placeholder="Arrive avant midi pour éviter la file."
        multiline
        numberOfLines={4}
        maxLength={STOP_MAX_LENGTH.tip}
        value={form.tip}
        onChangeText={(tip) => change({ tip })}
      />

      <StopPhotoField
        photos={trip.media.filter((media) => media.type === 'photo')}
        mediaCount={trip.media.length}
        selectedId={form.photoMediaId}
        upload={upload}
        onSelect={(photoMediaId) => change({ photoMediaId })}
      />
    </Screen>
  );
}
