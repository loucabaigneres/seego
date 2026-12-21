import * as WebBrowser from 'expo-web-browser';

import { WEB_URL } from '@/env';

/** The legal pages live on the web app; the mobile app opens them in an in-app browser. */
export const LEGAL_PATHS = {
  terms: '/cgu',
  privacy: '/confidentialite',
  legalNotice: '/mentions-legales',
} as const;

export function openLegalPage(page: keyof typeof LEGAL_PATHS) {
  void WebBrowser.openBrowserAsync(`${WEB_URL}${LEGAL_PATHS[page]}`);
}
