import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';

/** Header the API reads to refuse the versions it no longer supports (see `apps/api/src/lib/mobileVersion.ts`). */
const MOBILE_APP_HEADER = 'x-seego-mobile-app';

const STORE_URLS = {
  ios: 'https://apps.apple.com/app/id6844204145',
  android: 'https://play.google.com/store/apps/details?id=fr.seego.app',
};

export function openStore(): void {
  void Linking.openURL(Platform.OS === 'android' ? STORE_URLS.android : STORE_URLS.ios);
}

/** `{ 'x-seego-mobile-app': 'ios/1.2.0' }`. Nothing on web: a browser always runs the latest code. */
export function getAppVersionHeaders(): Record<string, string> {
  const version = Constants.expoConfig?.version;
  if (Platform.OS === 'web' || !version) return {};
  return { [MOBILE_APP_HEADER]: `${Platform.OS}/${version}` };
}

let updateRequired = false;
const listeners = new Set<() => void>();

/** Called with every API error: remembers, until the app restarts, that this version is refused. */
export function checkUpdateRequired(data: { upgradeRequired?: boolean } | null | undefined): void {
  if (updateRequired || !data?.upgradeRequired) return;
  updateRequired = true;
  listeners.forEach((listener) => listener());
}

export function isUpdateRequired(): boolean {
  return updateRequired;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True once the API has refused this version of the app. */
export function useUpdateRequired(): boolean {
  return useSyncExternalStore(subscribe, isUpdateRequired);
}
