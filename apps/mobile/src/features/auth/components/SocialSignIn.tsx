import * as AppleAuthentication from 'expo-apple-authentication';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { radii } from '@seego/ui';
import { AppleLogo, Button, GoogleLogo, Notice, Text } from '@/ui';

import { useAppleSignIn } from '../hooks/useAppleSignIn';
import { useRedirectSignIn } from '../hooks/useRedirectSignIn';
import { openLegalPage } from '../lib/legal-links';

/** Same height as our `md` buttons (min-h-14). */
const BUTTON_HEIGHT = 56;

type Provider = 'apple' | 'google';

export function SocialSignIn() {
  // Apple: native sheet on iOS, browser on Android. Both hooks always run, only one is used.
  const appleNative = useAppleSignIn();
  const appleRedirect = useRedirectSignIn('apple');
  const apple = Platform.OS === 'android' ? appleRedirect : appleNative;
  const google = useRedirectSignIn('google');
  // Each hook keeps its own error: show only the one of the provider tried last.
  const [lastTried, setLastTried] = useState<Provider | null>(null);
  const isPending = apple.isPending || google.isPending;
  let error: string | null = null;
  if (lastTried === 'apple') error = apple.error;
  else if (lastTried === 'google') error = google.error;

  const signInWith = (provider: Provider) => {
    setLastTried(provider);
    if (provider === 'apple') void apple.signIn();
    else void google.signIn();
  };

  return (
    <View className="gap-5">
      <View className="gap-3">
        {appleNative.isAvailable && (
          // Apple's own button, as its guidelines require. It has no loading state:
          // it fades and stops taking taps while a sign-in runs.
          <View
            pointerEvents={isPending ? 'none' : 'auto'}
            aria-busy={apple.isPending}
            className={isPending ? 'opacity-50' : undefined}
          >
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={radii.button}
              style={{ height: BUTTON_HEIGHT, width: '100%' }}
              onPress={() => signInWith('apple')}
            />
          </View>
        )}

        {Platform.OS === 'android' && (
          <Button
            label="Continuer avec Apple"
            variant="apple"
            leading={<AppleLogo />}
            loading={apple.isPending}
            disabled={google.isPending}
            onPress={() => signInWith('apple')}
          />
        )}

        <Button
          label="Continuer avec Google"
          variant="outline"
          leading={<GoogleLogo />}
          loading={google.isPending}
          disabled={apple.isPending}
          onPress={() => signInWith('google')}
        />
      </View>

      {/* Apple and Google create the account on the first sign-in: no checkbox there. */}
      <Text variant="caption" className="text-center">
        En continuant avec Apple ou Google, tu acceptes nos{' '}
        <Text variant="caption" tone="brand" role="link" className="underline" onPress={() => openLegalPage('terms')}>
          CGU
        </Text>{' '}
        et notre{' '}
        <Text variant="caption" tone="brand" role="link" className="underline" onPress={() => openLegalPage('privacy')}>
          politique de confidentialité
        </Text>
        .
      </Text>

      {error && <Notice message={error} />}

      <View className="flex-row items-center gap-3" aria-hidden>
        <View className="h-px flex-1 bg-line" />
        <Text variant="caption">ou avec ton email</Text>
        <View className="h-px flex-1 bg-line" />
      </View>
    </View>
  );
}
