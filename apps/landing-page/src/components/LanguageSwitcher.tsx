import { useI18n } from '../i18n/context';
import { LOCALE_NAMES, LOCALES } from '../i18n/locale';

/** FR / EN toggle for the header. Each option is labelled in its own language. */
export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t.header.language}
      className={`inline-flex items-center rounded-full border border-line bg-surface/80 p-0.5 ${className}`}
    >
      {LOCALES.map((option) => {
        const active = option === locale;
        return (
          <button
            key={option}
            type="button"
            lang={option}
            aria-label={LOCALE_NAMES[option]}
            aria-pressed={active}
            onClick={() => !active && setLocale(option)}
            className={`h-7 cursor-pointer rounded-full px-2.5 text-[0.65rem] font-bold uppercase tracking-[0.15em] transition focus-visible:ring-4 focus-visible:ring-cta/30 focus-visible:outline-none ${
              active ? 'bg-ink text-ink-inverse' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
