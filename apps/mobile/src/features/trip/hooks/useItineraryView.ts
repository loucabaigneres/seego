import { useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type ItineraryView = 'itinerary' | 'map';

/**
 * `Screen`'s gap-4 between the toolbar and the content. No bottom padding: `TripMap` bleeds over it,
 * down to the bottom edge of the screen (the trip screen drops its bottom safe area for the map).
 */
const CONTENT_GAP = 16;

/**
 * Itinerary shown as a timeline or as a map. The map fills the screen under the sticky toolbar,
 * so switching to it scrolls the hero away.
 */
export function useItineraryView(scrollToPicker: (animated?: boolean) => void) {
  const [view, setView] = useState<ItineraryView>('itinerary');
  const [toolbarHeight, setToolbarHeight] = useState(0);
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  return {
    view,
    setView: (next: ItineraryView) => {
      setView(next);
      // Next frame: the map has to be laid out first, or the scroll stops short of the picker.
      if (next === 'map') requestAnimationFrame(() => scrollToPicker(true));
    },
    mapHeight: windowHeight - insets.top - toolbarHeight - CONTENT_GAP,
    onToolbarLayout: (event: LayoutChangeEvent) => {
      setToolbarHeight(event.nativeEvent.layout.height);
    },
  };
}
