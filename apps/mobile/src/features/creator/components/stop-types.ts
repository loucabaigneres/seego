import { BedIcon, CompassIcon, ForkKnifeIcon, MapPinIcon, type AppIcon } from '@/ui/icons';

import type { StopType } from '../lib/stopForm';

/** How each type of stop is named and drawn. */
export const STOP_TYPES: Record<StopType, { label: string; icon: AppIcon; featuresTitle: string }> =
  {
    activity: {
      label: 'Activité',
      icon: CompassIcon,
      featuresTitle: 'Particularités de l’activité',
    },
    restaurant: { label: 'Resto', icon: ForkKnifeIcon, featuresTitle: 'Particularités du resto' },
    hotel: { label: 'Hôtel', icon: BedIcon, featuresTitle: 'Particularités de l’hôtel' },
    other: { label: 'Autre', icon: MapPinIcon, featuresTitle: 'Particularités de l’étape' },
  };
