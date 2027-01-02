import '../global.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { ShareIntentProvider } from 'expo-share-intent';
import { StatusBar } from 'expo-status-bar';
import { LogBox } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ClipboardLinkBanner } from '@/features/inspirations/components/ClipboardLinkBanner';
import { ShareIntentRedirect } from '@/features/inspirations/components/ShareIntentRedirect';
import { useAnalytics } from '@/hooks/useAnalytics';
import { useErrorTrackingUser } from '@/hooks/useErrorTrackingUser';
import { initAnalytics } from '@/lib/analytics';
import { useUpdateRequired } from '@/lib/app-update';
import { initErrorTracking } from '@/lib/error-tracking';
import { setupReactQueryForNative } from '@/lib/react-query-native';
import { queryClient, trpc } from '@/lib/trpc';
import { colors } from '@seego/ui';

// shortcut: NativeWind 4's css-interop touches ImageBackground on load (RN 0.88 deprecation); we never use it. Remove when NativeWind ships a fix.
LogBox.ignoreLogs(['ImageBackground is deprecated']);
initErrorTracking();
void initAnalytics();
setupReactQueryForNative();
// Home makes no API call for a guest: ask at launch whether this version is still supported. A refusal
// is caught by the tRPC link; any other failure (offline…) is ignored by `prefetchQuery`. The answer
// is reused by the update banner of the home screen.
void queryClient.prefetchQuery(trpc.checkAppVersion.queryOptions());

export default function RootLayout() {
  useErrorTrackingUser();
  useAnalytics();
  const updateRequired = useUpdateRequired();
  // Fonts are embedded in the native build by the `expo-font` config plugin (app.json), so they are
  // available from the first frame: nothing to load or wait for here.
  return (
    // Top of the tree, as the lib requires: a share can arrive before anything else mounts.
    <ShareIntentProvider>
      <GestureHandlerRootView className="flex-1">
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          {!updateRequired && <ShareIntentRedirect />}
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          >
            <Stack.Protected guard={!updateRequired}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="onboarding" />
              <Stack.Screen name="discovery" options={{ gestureEnabled: false }} />
              <Stack.Screen name="creators/[handle]" />
              <Stack.Screen name="creators/trip/[tripId]" />
              <Stack.Screen name="trip/configure" />
              <Stack.Screen name="trip/[tripId]/index" />
              <Stack.Screen name="trip/[tripId]/participants" />
              <Stack.Screen name="group/create" />
              <Stack.Screen name="settings" />
              <Stack.Screen name="delete-account" />
              <Stack.Screen name="inspiration/import" />
              <Stack.Screen name="trip/[tripId]/welcome" options={{ gestureEnabled: false }} />
              <Stack.Screen name="join/index" />
              <Stack.Screen name="join/[inviteCode]" />
              <Stack.Screen name="auth/sign-in" options={{ presentation: 'modal' }} />
              <Stack.Screen name="auth/sign-up" options={{ presentation: 'modal' }} />
              <Stack.Screen name="auth/forgot-password" options={{ presentation: 'modal' }} />
            </Stack.Protected>
            <Stack.Protected guard={updateRequired}>
              <Stack.Screen name="update-required" options={{ gestureEnabled: false }} />
            </Stack.Protected>
          </Stack>
          {!updateRequired && <ClipboardLinkBanner />}
        </QueryClientProvider>
      </GestureHandlerRootView>
    </ShareIntentProvider>
  );
}
