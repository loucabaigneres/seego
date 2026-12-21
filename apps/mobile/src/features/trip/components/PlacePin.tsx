import { View } from 'react-native';

import { categoryMeta } from '@/domain/place';
import { colors } from '@seego/ui';
import { cn, Text } from '@/ui';

import { CategoryIcon } from './category-icons';

export const PIN_SIZE = 34;
export const SELECTED_PIN_SIZE = 48;

export interface PlacePinProps {
  category: string | null;
  /** The step in its day ("2") or the day ("J3"); null shows the category pictogram. */
  label: string | null;
  selected: boolean;
}

/**
 * Disc in the category colour with its label; the selected one grows.
 * Drawn once as a bitmap by the map (`tracksViewChanges={false}`): its key must change with
 * `selected` for the new look to show.
 */
export function PlacePin({ category, label, selected }: PlacePinProps) {
  const { fill, ink } = categoryMeta(category).colors;
  const size = selected ? SELECTED_PIN_SIZE : PIN_SIZE;

  return (
    <View
      className={cn(
        'items-center justify-center rounded-full',
        selected ? 'border-[3px]' : 'border-2',
      )}
      style={{ width: size, height: size, backgroundColor: fill, borderColor: colors.background }}
    >
      {label === null ? (
        <CategoryIcon category={category} size={selected ? 22 : 16} color={ink} />
      ) : (
        <Text
          className={cn(
            'font-display',
            // "J3" is wider than a step number.
            label.length > 1
              ? selected
                ? 'text-[17px] leading-6'
                : 'text-[13px] leading-5'
              : selected
                ? 'text-[22px] leading-7'
                : 'text-[17px] leading-6',
          )}
          style={{ color: ink }}
        >
          {label}
        </Text>
      )}
    </View>
  );
}
