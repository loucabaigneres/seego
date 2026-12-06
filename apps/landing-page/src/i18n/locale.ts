export const LOCALES = ['fr', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

/** French is the site's reference language: crawlers and unknown browsers get it. */
export const DEFAULT_LOCALE: Locale = 'fr';

/** Language names, written in their own language (for the switcher). */
export const LOCALE_NAMES: Record<Locale, string> = { fr: 'Français', en: 'English' };

// localStorage: the language is a preference the visitor picked, it should outlive the session.
const STORAGE_KEY = 'seego_locale';
const QUERY_PARAM = 'lang';

const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (LOCALES as readonly string[]).includes(value);

// Crawlers usually report an English browser: they must still index the French page.
const isBot = () => /bot|crawl|spider|slurp|preview|lighthouse/i.test(navigator.userAgent);

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeLocale(locale: Locale): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Private mode / storage disabled: the choice only lasts for this page view.
  }
}

/**
 * The language to show, by priority: `?lang=en` in the URL (campaign links), the visitor's
 * previous choice, then the browser's preferred languages. French otherwise.
 */
export function detectLocale(): Locale {
  const param = new URLSearchParams(window.location.search).get(QUERY_PARAM);
  if (isLocale(param)) {
    storeLocale(param);
    return param;
  }

  const stored = readStored();
  if (isLocale(stored)) return stored;

  if (isBot()) return DEFAULT_LOCALE;
  const preferred = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of preferred) {
    const base = tag?.split('-')[0].toLowerCase();
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}
