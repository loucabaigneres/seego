import { useI18n } from '../i18n/context';
import { acceptAnalytics, analyticsEnabled, refuseAnalytics, useConsent } from '../lib/analytics';

/** Asks once for permission to measure the audience. Accepting and refusing are equally easy. */
export function ConsentBanner() {
  const { t } = useI18n();
  const consent = useConsent();

  if (!analyticsEnabled || consent !== 'pending') return null;

  return (
    <div
      role="dialog"
      aria-label={t.consent.label}
      className="fixed inset-x-4 bottom-4 z-50 rounded-2xl border border-line bg-surface p-4 shadow-xl shadow-ink/10 sm:right-auto sm:max-w-sm"
    >
      <p className="text-sm font-bold text-ink">{t.consent.title}</p>
      <p className="mt-1 text-xs leading-relaxed text-ink-muted">{t.consent.body}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={refuseAnalytics}
          className="h-10 cursor-pointer rounded-xl border border-line bg-surface text-xs font-bold text-ink transition hover:bg-surface focus-visible:ring-4 focus-visible:ring-cta/30 focus-visible:outline-none active:scale-95"
        >
          {t.consent.refuse}
        </button>
        <button
          type="button"
          onClick={acceptAnalytics}
          className="h-10 cursor-pointer rounded-xl bg-cta text-xs font-bold text-ink transition hover:brightness-105 focus-visible:ring-4 focus-visible:ring-cta/30 focus-visible:outline-none active:scale-95"
        >
          {t.consent.accept}
        </button>
      </div>
    </div>
  );
}
