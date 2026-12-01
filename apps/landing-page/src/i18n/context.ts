import { createContext, useContext } from 'react';
import type { Locale } from './locale';
import { fr, type Messages } from './messages/fr';

export type I18n = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** Copy for the current language, e.g. `t.faq.title`. */
  t: Messages;
};

export const I18nContext = createContext<I18n>({ locale: 'fr', setLocale: () => {}, t: fr });

export const useI18n = () => useContext(I18nContext);
