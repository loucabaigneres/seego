import type { ReactNode } from 'react';
import { Pressable, type PressableProps } from 'react-native';

import { colors } from '@seego/ui';

import { cn } from './cn';
import type { AppIcon } from './icons';
import { Spinner } from './Spinner';
import { Text } from './Text';

const VARIANTS = {
  // Vino with pesca text, like the onboarding choice icons.
  primary: { container: 'bg-brand', text: 'text-accent', icon: colors.accent, spinner: 'accent' },
  secondary: { container: 'bg-brand', text: 'text-accent', icon: colors.accent, spinner: 'accent' },
  // The one highlighted action of a screen (apricot, notte text).
  cta: { container: 'bg-cta', text: 'text-ink', icon: colors.ink.DEFAULT, spinner: 'ink' },
  outline: {
    container: 'border border-brand',
    text: 'text-brand',
    icon: colors.brand,
    spinner: 'brand',
  },
  ghost: { container: '', text: 'text-brand underline', icon: colors.brand, spinner: 'brand' },
  // Secondary actions listed in a sheet: no underline, they don't read as links.
  text: { container: '', text: 'text-brand', icon: colors.brand, spinner: 'brand' },
  // On a vino background: main action on cream, secondary ones on pesca.
  onBrand: { container: 'bg-background', text: 'text-brand', icon: colors.brand, spinner: 'brand' },
  onBrandSoft: { container: 'bg-accent', text: 'text-brand', icon: colors.brand, spinner: 'brand' },
} as const;

const SIZES = {
  md: 'min-h-14 px-6',
  sm: 'min-h-11 px-4',
} as const;

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  label: string;
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  loading?: boolean;
  /** Phosphor icon rendered after the label. */
  icon?: AppIcon;
  /** Rendered before the label, e.g. a brand logo that must keep its own colours. */
  leading?: ReactNode;
  className?: string;
}

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  icon: Icon,
  leading,
  className,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const styles = VARIANTS[variant];

  return (
    <Pressable
      role="button"
      aria-disabled={isDisabled}
      aria-busy={loading}
      disabled={isDisabled}
      className={cn(
        'flex-row items-center justify-center gap-2 rounded-button active:opacity-80',
        styles.container,
        SIZES[size],
        isDisabled && 'opacity-50',
        className,
      )}
      {...props}
    >
      {loading && <Spinner tone={styles.spinner} />}
      {!loading && leading}
      <Text
        variant="label"
        // Small buttons often sit side by side: at large system text sizes, shrink the label to its
        // width rather than overflow onto the padding.
        numberOfLines={size === 'sm' ? 1 : undefined}
        adjustsFontSizeToFit={size === 'sm'}
        minimumFontScale={0.75}
        className={cn('shrink', styles.text)}
      >
        {label}
      </Text>
      {!loading && Icon && <Icon size={20} color={styles.icon} />}
    </Pressable>
  );
}
