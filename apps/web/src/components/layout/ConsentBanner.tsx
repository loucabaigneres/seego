import { acceptAnalytics, analyticsEnabled, refuseAnalytics, useConsent } from '@/lib/analytics';

/** Asks once for permission to measure the audience. Accepting and refusing are equally easy. */
export function ConsentBanner() {
  const consent = useConsent();

  if (!analyticsEnabled || consent !== 'pending') return null;

  return (
    <div
      role="dialog"
      aria-label="Mesure d'audience"
      className="fixed inset-x-4 bottom-4 z-60 rounded-card border border-line bg-surface p-4 shadow-xl shadow-ink/10 sm:right-auto sm:max-w-sm"
    >
      <p className="text-sm font-bold text-ink">On mesure l'audience, mais seulement si tu veux</p>
      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
        Seego utilise PostHog pour comprendre comment l'app est utilisée et l'améliorer, y compris
        des enregistrements anonymisés de navigation. Tant que tu n'as pas répondu, on compte
        seulement les pages vues, de façon anonyme et sans cookie. Si tu refuses, on ne mesure plus
        rien. Tu peux changer d'avis à tout moment depuis le pied de page.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={refuseAnalytics}
          className="h-10 cursor-pointer rounded-xl border border-line bg-surface text-xs font-bold text-ink transition hover:bg-background focus-visible:ring-4 focus-visible:ring-cta/30 focus-visible:outline-none active:scale-95"
        >
          Refuser
        </button>
        <button
          type="button"
          onClick={acceptAnalytics}
          className="h-10 cursor-pointer rounded-xl bg-cta text-xs font-bold text-ink transition hover:brightness-105 focus-visible:ring-4 focus-visible:ring-cta/30 focus-visible:outline-none active:scale-95"
        >
          Accepter
        </button>
      </div>
    </div>
  );
}
