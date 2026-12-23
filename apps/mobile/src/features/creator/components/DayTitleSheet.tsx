import { useState } from 'react';
import { View } from 'react-native';

import { Button, Notice, Sheet, TextField } from '@/ui';

import type { Itinerary } from '../hooks/useItinerary';
import type { TripDay } from '../lib/stopForm';

/** City or title of a day; stays open, text kept, when it could not be saved. */
export function DayTitleSheet({
  day,
  itinerary,
  onClose,
}: {
  day: TripDay | null;
  itinerary: Itinerary;
  onClose: () => void;
}) {
  return (
    <Sheet visible={day !== null} onClose={onClose} title={day ? `Jour ${day.dayNumber}` : undefined}>
      {day && <TitleForm key={day.dayNumber} day={day} itinerary={itinerary} onSaved={onClose} />}
    </Sheet>
  );
}

function TitleForm({
  day,
  itinerary,
  onSaved,
}: {
  day: TripDay;
  itinerary: Itinerary;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(day.title ?? '');
  const save = () => itinerary.saveTitle(day.dayNumber, title, onSaved);

  return (
    <View className="gap-4">
      <TextField
        label="Ville ou titre du jour"
        placeholder="Pompéi et Sorrente"
        value={title}
        onChangeText={setTitle}
        maxLength={80}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={save}
      />
      {itinerary.titleError && <Notice message={itinerary.titleError} />}
      <Button label="Enregistrer" loading={itinerary.isSavingTitle} onPress={save} />
    </View>
  );
}
