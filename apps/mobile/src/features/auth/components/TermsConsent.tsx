import { Pressable, View } from 'react-native';

import { colors } from '@seego/ui';
import { cn, Text } from '@/ui';
import { CheckIcon } from '@/ui/icons';

import { openLegalPage } from '../lib/legal-links';

interface TermsConsentProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  disabled?: boolean;
}

/** "J'accepte les CGU" checkbox of the sign-up form, with links to the terms and the privacy policy. */
export function TermsConsent({ checked, onChange, error, disabled }: TermsConsentProps) {
  return (
    <View className="gap-1.5">
      <View className="flex-row items-start gap-3">
        <Pressable
          role="checkbox"
          aria-checked={checked}
          aria-label="J’accepte les conditions générales d’utilisation"
          aria-invalid={!!error}
          disabled={disabled}
          hitSlop={12}
          onPress={() => onChange(!checked)}
          className={cn(
            'mt-0.5 h-6 w-6 items-center justify-center rounded-[6px] border',
            checked ? 'border-brand bg-brand' : error ? 'border-brand' : 'border-line-strong',
          )}
        >
          {checked && <CheckIcon size={16} color={colors.accent} weight="bold" />}
        </Pressable>
        <Text variant="caption" tone="secondary" className="flex-1">
          J’accepte les{' '}
          <Text
            variant="caption"
            tone="brand"
            role="link"
            className="underline"
            onPress={() => openLegalPage('terms')}
          >
            conditions générales d’utilisation
          </Text>{' '}
          et je confirme avoir lu la{' '}
          <Text
            variant="caption"
            tone="brand"
            role="link"
            className="underline"
            onPress={() => openLegalPage('privacy')}
          >
            politique de confidentialité
          </Text>
          .
        </Text>
      </View>
      {error && (
        <Text variant="caption" tone="brand" role="alert">
          {error}
        </Text>
      )}
    </View>
  );
}
