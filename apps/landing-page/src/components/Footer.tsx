import { useI18n } from '../i18n/context';
import { analyticsEnabled, resetConsent } from '../lib/analytics';
import { ROUTES } from '../lib/legal';

const linkClass =
  'text-xs text-ink-muted underline-offset-2 transition hover:text-ink hover:underline';

export function Footer() {
  const { t } = useI18n();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-line/60 bg-background">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-center sm:flex-row sm:px-6 sm:text-left">
        <a href={`${ROUTES.home}#top`} className="group flex items-center gap-1.5">
          <span className="text-lg font-extrabold tracking-tight text-ink">Seego</span>
          <span className="h-1.5 w-1.5 rounded-full bg-cta transition group-hover:scale-125" />
        </a>

        <div className="flex flex-col items-center gap-1 sm:items-end">
          <p className="text-xs text-ink-muted">
            © {year} Seego. {t.footer.madeWith}
          </p>
          <nav
            aria-label={t.footer.legalNav}
            className="flex flex-wrap justify-center gap-x-4 gap-y-1"
          >
            <a href={ROUTES.legalNotice} className={linkClass}>
              {t.footer.legalNotice}
            </a>
            <a href={ROUTES.privacy} className={linkClass}>
              {t.footer.privacy}
            </a>
            <a href={ROUTES.terms} className={linkClass}>
              {t.footer.terms}
            </a>
            {analyticsEnabled && (
              <button
                type="button"
                onClick={resetConsent}
                className={`cursor-pointer ${linkClass}`}
              >
                {t.footer.cookies}
              </button>
            )}
          </nav>
        </div>
      </div>
    </footer>
  );
}
