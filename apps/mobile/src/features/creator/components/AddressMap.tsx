import { View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { colors } from '@seego/ui';

export interface AddressMapProps {
  latitude: number;
  longitude: number;
}

/** Still picture of a spot on the map: it takes no gesture, the page scrolls over it. */
export function AddressMap({ latitude, longitude }: AddressMapProps) {
  return (
    <View
      pointerEvents="none"
      accessible
      role="img"
      aria-label="Carte : le lieu est marqué d’une épingle"
      className="h-[140px] overflow-hidden rounded-card bg-surface"
    >
      <MapView
        // Another address is another map: only the first region is read.
        key={`${latitude},${longitude}`}
        style={{ flex: 1 }}
        initialRegion={{ latitude, longitude, latitudeDelta: 0.006, longitudeDelta: 0.006 }}
        toolbarEnabled={false}
      >
        <Marker coordinate={{ latitude, longitude }} pinColor={colors.brand} />
      </MapView>
    </View>
  );
}
