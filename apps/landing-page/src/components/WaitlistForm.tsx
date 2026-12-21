import { ArrowRight, Loader2, Mail, PartyPopper } from 'lucide-react';
import type { FormEvent } from 'react';
import { useState } from 'react';
import { useI18n } from '../i18n/context';
import { track } from '../lib/analytics';
import { ROUTES } from '../lib/legal';
import { isValidEmail, submitWaitlist } from '../lib/waitlist';

type Status = 'idle' | 'loading' | 'error';

type WaitlistFormProps = {
  joinedEmail: string | null;
  onJoined: (email: string) => void;
  /** Which form this is ('hero' | 'footer') — recorded as utm_content for conversion stats. */
  position: string;
  /** 'start' aligns the form left on desktop; 'center' keeps it centered. */
  align?: 'center' | 'start';
  /** 'dark' when the form sits on a dark surface (the boarding pass): text and errors flip. */
  tone?: 'light' | 'dark';
};

export function WaitlistForm({
  joinedEmail,
  onJoined,
  position,
  align = 'center',
  tone = 'light',
}: WaitlistFormProps) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  const alignClass = align === 'start' ? 'mx-auto lg:mx-0' : 'mx-auto';

  if (joinedEmail) {
    return (
      <div
        className={`flex max-w-md items-start gap-3 rounded-2xl border border-cta/20 bg-background/90 p-4 text-left shadow-sm ${alignClass}`}
        role="status"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-brand">
          <PartyPopper className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm font-bold text-ink">{t.waitlist.joinedTitle}</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {t.waitlist.joinedBefore} <span className="font-semibold text-ink">{joinedEmail}</span>{' '}
            {t.waitlist.joinedAfter}
          </p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === 'loading') return;

    if (!isValidEmail(email)) {
      track('waitlist_submit_failed', { position, reason: 'invalid_email' });
      setStatus('error');
      setError(t.waitlist.invalidEmail);
      return;
    }

    setStatus('loading');
    setError(null);
    try {
      const consentText = `${t.waitlist.consentBefore}${t.waitlist.consentLink}${t.waitlist.consentAfter}`;
      await submitWaitlist(email, position, consentText);
      onJoined(email);
    } catch {
      track('waitlist_submit_failed', { position, reason: 'server_error' });
      setStatus('error');
      setError(t.waitlist.serverError);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className={`w-full max-w-md ${alignClass}`}>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Mail
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            aria-label={t.waitlist.emailLabel}
            aria-invalid={status === 'error'}
            placeholder={t.waitlist.placeholder}
            value={email}
            onFocus={() => {
              if (started) return;
              setStarted(true);
              track('waitlist_form_started', { position });
            }}
            onChange={(event) => {
              setEmail(event.target.value);
              if (status === 'error') {
                setStatus('idle');
                setError(null);
              }
            }}
            className="h-13 w-full rounded-2xl border border-line bg-background/90 pl-11 pr-4 text-base font-medium text-ink sm:text-sm shadow-sm outline-none transition placeholder:text-ink-muted focus:border-cta focus:ring-4 focus:ring-cta/15"
          />
        </div>
        <button
          type="submit"
          disabled={status === 'loading'}
          className="group inline-flex h-13 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-cta px-6 text-sm font-bold text-ink shadow-md shadow-cta/25 transition hover:brightness-105 focus-visible:ring-4 focus-visible:ring-cta/30 focus-visible:outline-none active:scale-95 disabled:cursor-wait disabled:opacity-80"
        >
          {status === 'loading' ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t.waitlist.loading}</span>
            </>
          ) : (
            <>
              <span>{t.waitlist.submit}</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </div>

      <p
        className={`mt-2.5 text-[11px] leading-snug ${tone === 'dark' ? 'text-ink-inverse/80' : 'text-ink-muted'} ${align === 'start' ? 'text-center lg:text-left' : 'text-center'}`}
      >
        {t.waitlist.consentBefore}
        <a
          href={ROUTES.privacy}
          className={`font-semibold underline underline-offset-2 ${tone === 'dark' ? 'text-ink-inverse decoration-ink-inverse/50 hover:decoration-ink-inverse' : 'text-ink decoration-accent/50 hover:decoration-accent'}`}
        >
          {t.waitlist.consentLink}
        </a>
        {t.waitlist.consentAfter}
      </p>

      {error && (
        <p
          className={`mt-2.5 text-xs font-semibold ${tone === 'dark' ? 'text-cta' : 'text-brand'}`}
          role="alert"
        >
          {error}
        </p>
      )}
    </form>
  );
}
