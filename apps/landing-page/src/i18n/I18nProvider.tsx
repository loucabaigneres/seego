import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { track } from '../lib/analytics';
import { I18nContext } from './context';
import { detectLocale, storeLocale, type Locale } from './locale';
import { en } from './messages/en';
import { fr, type Messages } from './messages/fr';

const MESSAGES: Record<Locale, Messages> = { fr, en };

/** Picks the visitor's language once, and keeps <html lang> and the meta description in sync. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectLocale);

  const setLocale = useCallback((next: Locale) => {
    storeLocale(next);
    setLocaleState(next);
    track('language_changed', { locale: next });
    // A `?lang=` campaign parameter would otherwise bring the old language back on reload.
    const url = new URL(window.location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', next);
      window.history.replaceState(window.history.state, '', url);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', MESSAGES[locale].meta.description);
  }, [locale]);

  const value = useMemo(() => ({ locale, setLocale, t: MESSAGES[locale] }), [locale, setLocale]);

  return <I18nContext value={value}>{children}</I18nContext>;
}
