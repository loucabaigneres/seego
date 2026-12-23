import { router } from 'expo-router';
import { useState } from 'react';
import { View, type ScrollView } from 'react-native';
import type { AnimatedRef } from 'react-native-reanimated';

import { Button, Notice, Text } from '@/ui';
import { PlusIcon } from '@/ui/icons';

import { useItinerary } from '../hooks/useItinerary';
import type { TripDay } from '../lib/stopForm';
import { DURATION_RANGE } from '../lib/tripInfos';
import { DayCard } from './DayCard';
import { DayTitleSheet } from './DayTitleSheet';

/** Wizard step « 3 · Itinéraire »: the days of the trip and their stops, dragged to order. */
export function ItineraryStep({
  tripId,
  days,
  isAddingDay,
  onAddDay,
  scrollableRef,
}: {
  tripId: string;
  days: TripDay[];
  isAddingDay: boolean;
  onAddDay: () => void;
  /** The screen's scroll view: a day scrolls it while a stop is dragged to an edge. */
  scrollableRef: AnimatedRef<ScrollView>;
}) {
  const itinerary = useItinerary(tripId);
  const [openDays, setOpenDays] = useState<number[]>([1]);
  const [renamed, setRenamed] = useState<TripDay | null>(null);

  const toggle = (dayNumber: number) =>
    setOpenDays((open) =>
      open.includes(dayNumber) ? open.filter((n) => n !== dayNumber) : [...open, dayNumber],
    );
  const openStop = (day: number, stopId?: string) =>
    router.push({
      pathname: '/creator/trip/[tripId]/stop',
      params: { tripId, day: String(day), ...(stopId && { stopId }) },
    });

  return (
    <View className="gap-6">
      <View className="gap-2">
        <Text variant="title" role="heading">
          Raconte-le, jour par jour
        </Text>
        <Text tone="muted">
          Ajoute tes étapes dans l’ordre : lieux, restos, hôtels, avec l’heure et ton conseil.
        </Text>
      </View>

      {itinerary.orderError && <Notice message={itinerary.orderError} />}

      <View className="gap-2.5">
        {days.map((day) => (
          <DayCard
            key={day.dayNumber}
            day={day}
            isOpen={openDays.includes(day.dayNumber)}
            onToggle={() => toggle(day.dayNumber)}
            onRename={() => {
              itinerary.resetTitle();
              setRenamed(day);
            }}
            onAddStop={() => openStop(day.dayNumber)}
            onEditStop={(stopId) => openStop(day.dayNumber, stopId)}
            onReorder={(ids) => itinerary.setOrder(day.dayNumber, ids)}
            scrollableRef={scrollableRef}
          />
        ))}
        {days.length < DURATION_RANGE.max && (
          <Button
            label="Ajouter un jour"
            variant="outline"
            icon={PlusIcon}
            loading={isAddingDay}
            onPress={onAddDay}
          />
        )}
      </View>

      <DayTitleSheet day={renamed} itinerary={itinerary} onClose={() => setRenamed(null)} />
    </View>
  );
}
