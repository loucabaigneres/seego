import { Text } from 'react-native';

import { MAX_FONT_SCALE } from './Text';
import { cn } from './cn';

export function Wordmark({
  inverse = false,
  className,
}: {
  inverse?: boolean;
  className?: string;
}) {
  return (
    <Text
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      role="heading"
      aria-label="Seego"
      className={cn(
        'font-display text-section android:pb-0.5',
        inverse ? 'text-ink-inverse' : 'text-brand',
        className,
      )}
    >
      See<Text className="font-display-italic">go</Text>
      <Text className="text-cta">.</Text>
    </Text>
  );
}
