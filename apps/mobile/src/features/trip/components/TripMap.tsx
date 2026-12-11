import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

import { colors } from '@seego/ui';

import { EmptyState, SCREEN_PADDING } from '@/ui';
import { MapTrifoldIcon } from '@/ui/icons';

import { useTripMap } from '../hooks/useTripMap';
import type { TripDay } from '../hooks/useTrip';
import { CategoryFilter } from './CategoryFilter';
import { MapPlaceCard } from './MapPlaceCard';
import { PIN_SIZE, PlacePin, SELECTED_PIN_SIZE } from './PlacePin';

export interface TripMapProps {
  /** The days picked in the day picker. */
  days: TripDay[];
  /** Height of the whole block, filters included. */
  height: number;
}

const REFRAME_DURATION_MS = 300;

/** The itinerary's places as category pins, with a category filter and the tapped place's card. */
export function TripMap({ days, height }: TripMapProps) {
  const map = useTripMap(days);
  const mapRef = useRef<MapView>(null);

  // Reframe whenever the day or category filter changes the pins on screen.
  const visibleIds = map.visiblePins.map((pin) => pin.id).join(',');
  const reframe = useEffectEvent(() => {
    if (map.region) mapRef.current?.animateToRegion(map.region, REFRAME_DURATION_MS);
  });
  useEffect(() => {
    reframe();
  }, [visibleIds]);

  if (!map.hasPins || !map.region) {
    return (
      <View style={{ height, marginBottom: -SCREEN_PADDING }}>
        <EmptyState
          icon={MapTrifoldIcon}
          title="Aucun lieu localisé"
          description="Les lieux de ces jours n’ont pas encore d’adresse sur la carte."
        />
      </View>
    );
  }

  const { selectedPin } = map;

  return (
    // Full bleed, down to the bottom of the screen.
    <View
      className="gap-3"
      style={{ height, marginHorizontal: -SCREEN_PADDING, marginBottom: -SCREEN_PADDING }}
    >
      <CategoryFilter
        categories={map.categories}
        selected={map.category}
        onToggle={map.toggleCategory}
      />

      <View className="flex-1 overflow-hidden bg-surface">
        <MapView
          ref={mapRef}
          style={{ flex: 1 }}
          initialRegion={map.region}
          toolbarEnabled={false}
          // iOS also reports pin taps here: only a tap on the map itself closes the card.
          onPress={(event) => {
            if (event.nativeEvent.action !== 'marker-press') map.clearSelection();
          }}
        >
          {map.routes.map((route, index) => (
            <Polyline
              // Two days can walk the same places in the same order: the index keeps keys unique.
              key={`${index}:${route.map((c) => `${c.latitude},${c.longitude}`).join(';')}`}
              coordinates={route}
              strokeColor={colors.brand}
              strokeWidth={2}
              lineDashPattern={[5, 6]}
            />
          ))}
          {map.visiblePins.map((pin) => {
            const selected = pin.id === selectedPin?.id;
            return (
              <PinMarker
                // The pin is a bitmap: a new key redraws it in its selected look.
                key={`${pin.id}-${selected}`}
                coordinate={pin.coordinate}
                title={pin.activity.locationName ?? pin.activity.title}
                category={pin.category}
                label={pin.repeated ? null : map.overview ? `J${pin.dayIndex}` : String(pin.step)}
                shift={map.shifts.get(pin.id) ?? 0}
                selected={selected}
                onPress={() => map.select(pin.id)}
              />
            );
          })}
        </MapView>

        {selectedPin && <MapPlaceCard pin={selectedPin} onClose={map.clearSelection} />}
      </View>
    </View>
  );
}

interface PinMarkerProps {
  coordinate: { latitude: number; longitude: number };
  title: string;
  category: string | null;
  label: string | null;
  /** Pin widths to the side, for places sharing a spot. */
  shift: number;
  selected: boolean;
  onPress: () => void;
}

function PinMarker({
  coordinate,
  title,
  category,
  label,
  shift,
  selected,
  onPress,
}: PinMarkerProps) {
  // Android snapshots the custom view into a bitmap: track it until its icon has been drawn,
  // then freeze it so the map does not redraw every pin on each frame.
  const [tracksViewChanges, setTracksViewChanges] = useState(true);

  return (
    <Marker
      coordinate={coordinate}
      accessibilityLabel={title}
      // Google Maps shifts by `anchor` (a fraction of the pin), Apple Maps by `centerOffset` (points).
      anchor={{ x: 0.5 - (shift * PIN_SIZE) / (selected ? SELECTED_PIN_SIZE : PIN_SIZE), y: 0.5 }}
      centerOffset={{ x: shift * PIN_SIZE, y: 0 }}
      tracksViewChanges={tracksViewChanges}
      onPress={onPress}
      style={{ zIndex: selected ? 1 : 0 }}
    >
      <View
        onLayout={() => requestAnimationFrame(() => setTracksViewChanges(false))}
        collapsable={false}
      >
        <PlacePin category={category} label={label} selected={selected} />
      </View>
    </Marker>
  );
}
