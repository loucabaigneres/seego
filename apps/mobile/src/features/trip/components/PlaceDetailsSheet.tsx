import { Image } from 'expo-image';
import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { categoryMeta, placePhotos } from '@/domain/place';
import { radii } from '@seego/ui';
import { Button, PlaceDetails, Sheet } from '@/ui';
import { PencilSimpleIcon } from '@/ui/icons';

import type { PlaceDetailsState } from '../hooks/usePlaceDetails';
import type { TripActivity } from '../hooks/useTrip';
import { CategoryIcon } from './category-icons';

/** Side padding of the sheet (px-6), on both sides. */
const SHEET_PADDING = 48;
const PHOTO_GAP = 8;

/** A tap on a planned place: its photos and details, as in the swipe deck, and "Modifier". */
export function PlaceDetailsSheet({ details }: { details: PlaceDetailsState }) {
  // Keeps the content while the closing animation plays.
  const [shown, setShown] = useState(details.place);
  if (details.place && details.place !== shown) setShown(details.place);

  return (
    <Sheet
      visible={details.place !== null}
      onClose={details.close}
      onDismiss={details.dismissed}
      title={shown ? `Jour ${shown.day.dayIndex} · étape ${shown.step}` : undefined}
    >
      {shown && (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="gap-5 pb-2">
          <Photos activity={shown.activity} />
          <PlaceDetails
            place={{ ...shown.activity, name: shown.activity.title, url: shown.activity.sourceUrl }}
          />
          <Button
            label="Modifier"
            variant="outline"
            icon={PencilSimpleIcon}
            onPress={details.edit}
          />
        </ScrollView>
      )}
    </Sheet>
  );
}

function Photos({ activity }: { activity: TripActivity }) {
  const { width } = useWindowDimensions();
  const photos = placePhotos(activity);
  const meta = categoryMeta(activity.category);
  const fullWidth = width - SHEET_PADDING;

  // No catalogue photo (a place without a catalogue entry): its category pictogram.
  if (photos.length === 0) {
    return (
      <View
        className="h-28 items-center justify-center rounded-card"
        style={{ backgroundColor: meta.colors.fill }}
      >
        <CategoryIcon category={activity.category} size={40} color={meta.colors.ink} />
      </View>
    );
  }

  // Several photos: the next one peeks in, so the row reads as scrollable.
  const photoWidth = photos.length > 1 ? fullWidth * 0.85 : fullWidth;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={photoWidth + PHOTO_GAP}
      decelerationRate="fast"
      contentContainerStyle={{ gap: PHOTO_GAP }}
    >
      {photos.map((url) => (
        <Image
          key={url}
          source={url}
          style={{ width: photoWidth, height: 220, borderRadius: radii.card }}
          contentFit="cover"
        />
      ))}
    </ScrollView>
  );
}
