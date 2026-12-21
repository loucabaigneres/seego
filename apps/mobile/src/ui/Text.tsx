import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { cn } from './cn';

// Fraunces is 1.23em tall but the serif sizes use ~1.05em lines: Android clips the last line's
// descenders (y, g, p) to the text box, unless bottom padding (inside its clip) leaves them room.
// Room needed: about 1.22 × font size − line height (g goes 0.245em below the baseline).
// Raw `font-display` texts with tight lines add their own `android:pb-*`.
const VARIANTS = {
  display: 'font-display text-display android:pb-[17px]',
  title: 'font-display text-title android:pb-2',
  section: 'font-display text-section android:pb-1',
  label: 'font-sans-semibold text-label',
  body: 'font-sans text-body',
  caption: 'font-sans text-caption',
  overline: 'font-sans-semibold text-overline uppercase tracking-[1.9px]',
} as const;

type Variant = keyof typeof VARIANTS;

const TONES = {
  default: 'text-ink',
  secondary: 'text-ink-secondary',
  muted: 'text-ink-muted',
  brand: 'text-brand',
  accent: 'text-accent',
  success: 'text-success-text',
  inverse: 'text-ink-inverse',
} as const;

export type TextTone = keyof typeof TONES;

const DEFAULT_TONE: Record<Variant, TextTone> = {
  display: 'default',
  title: 'default',
  section: 'default',
  label: 'default',
  body: 'default',
  caption: 'muted',
  overline: 'muted',
};

export interface TextProps extends RNTextProps {
  variant?: Variant;
  tone?: TextTone;
  className?: string;
}

/**
 * Cap on the system text size (iOS Dynamic Type, Android font scale). 1.35 is the top of the iOS
 * "Taille du texte" slider, so that setting applies in full; only the accessibility sizes (1.8 to
 * 3.6) are capped, as the fixed-size layouts (photo cards, pills) overflow beyond it.
 */
export const MAX_FONT_SCALE = 1.35;

export function Text({ variant = 'body', tone, className, ...props }: TextProps) {
  return (
    <RNText
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      className={cn(VARIANTS[variant], TONES[tone ?? DEFAULT_TONE[variant]], className)}
      {...props}
    />
  );
}
