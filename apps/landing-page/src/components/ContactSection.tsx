import { ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
import type { FormEvent } from 'react';
import { useState } from 'react';
import { useI18n } from '../i18n/context';
import { track } from '../lib/analytics';
import { ROUTES } from '../lib/legal';
import { trpc } from '../lib/trpc';
import { isValidEmail } from '../lib/waitlist';
import { Reveal } from './Reveal';

type Status = 'idle' | 'loading' | 'sent' | 'error';

const MESSAGE_MIN = 10;
const MESSAGE_MAX = 5000;

const fieldClass =
  'w-full rounded-2xl border border-line bg-background/90 px-4 text-base font-medium text-ink shadow-sm outline-none transition placeholder:text-ink-muted focus:border-cta focus:ring-4 focus:ring-cta/15 sm:text-sm';
const labelClass = 'mb-1.5 block text-xs font-bold text-ink';

/** "Nous contacter": a form that e-mails the visitor's message to the team (API `contact.send`). */
export function ContactSection() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  // Honeypot, hidden from people: bots fill every field.
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  const onFocus = () => {
    if (started) return;
    setStarted(true);
    track('contact_form_started');
  };

  const clearError = () => {
    if (status === 'error') {
      setStatus('idle');
      setError(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === 'loading') return;

    const invalid = !isValidEmail(email)
      ? t.contact.invalidEmail
      : !subject.trim()
        ? t.contact.subjectRequired
        : message.trim().length < MESSAGE_MIN
          ? t.contact.messageTooShort
          : null;
    if (invalid) {
      track('contact_submit_failed', { reason: 'invalid_input' });
      setStatus('error');
      setError(invalid);
      return;
    }

    setStatus('loading');
    setError(null);
    try {
      await trpc.contact.send.mutate({
        subject: subject.trim(),
        email: email.trim(),
        message: message.trim(),
        website: website || undefined,
      });
      // The e-mail and message are deliberately not sent to analytics.
      track('contact_sent');
      setStatus('sent');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch {
      track('contact_submit_failed', { reason: 'server_error' });
      setStatus('error');
      setError(t.contact.serverError);
    }
  };

  return (
    <section id="contact" className="mx-auto max-w-6xl px-5 pb-20 pt-4 sm:px-6 lg:pb-24">
      <Reveal className="grid gap-10 rounded-[2rem] border border-line/60 bg-surface p-6 sm:p-10 lg:grid-cols-[1fr_1.3fr] lg:gap-14">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-brand">
            {t.contact.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-display font-normal leading-tight tracking-tight text-ink sm:text-4xl">
            {t.contact.title}
          </h2>
          <p className="mt-3 max-w-sm text-base text-ink-muted">{t.contact.body}</p>
        </div>

        {status === 'sent' ? (
          <div
            className="flex flex-col items-start justify-center gap-3 rounded-2xl border border-cta/20 bg-background/90 p-6"
            role="status"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-brand">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-base font-bold text-ink">{t.contact.sentTitle}</p>
            <p className="text-sm text-ink-muted">{t.contact.sentBody}</p>
            <button
              type="button"
              onClick={() => setStatus('idle')}
              className="mt-1 cursor-pointer text-sm font-semibold text-ink underline decoration-accent/50 underline-offset-2 hover:decoration-accent"
            >
              {t.contact.sendAnother}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="contact-email" className={labelClass}>
                  {t.contact.emailLabel}
                </label>
                <input
                  id="contact-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  maxLength={254}
                  placeholder={t.contact.emailPlaceholder}
                  value={email}
                  onFocus={onFocus}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    clearError();
                  }}
                  className={`h-13 ${fieldClass}`}
                />
              </div>
              <div>
                <label htmlFor="contact-subject" className={labelClass}>
                  {t.contact.subjectLabel}
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  autoComplete="off"
                  maxLength={150}
                  placeholder={t.contact.subjectPlaceholder}
                  value={subject}
                  onFocus={onFocus}
                  onChange={(event) => {
                    setSubject(event.target.value);
                    clearError();
                  }}
                  className={`h-13 ${fieldClass}`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="contact-message" className={labelClass}>
                {t.contact.messageLabel}
              </label>
              <textarea
                id="contact-message"
                rows={5}
                maxLength={MESSAGE_MAX}
                placeholder={t.contact.messagePlaceholder}
                value={message}
                onFocus={onFocus}
                onChange={(event) => {
                  setMessage(event.target.value);
                  clearError();
                }}
                className={`resize-y py-3 ${fieldClass}`}
              />
            </div>

            {/* Honeypot: off-screen and out of the tab order */}
            <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
              <label htmlFor="contact-website">Website</label>
              <input
                id="contact-website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] leading-snug text-ink-muted sm:max-w-xs">
                {t.contact.noticeBefore}
                <a
                  href={ROUTES.privacy}
                  className="font-semibold text-ink underline decoration-accent/50 underline-offset-2 hover:decoration-accent"
                >
                  {t.contact.noticeLink}
                </a>
                {t.contact.noticeAfter}
              </p>
              <button
                type="submit"
                disabled={status === 'loading'}
                className="group inline-flex h-13 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-cta px-6 text-sm font-bold text-ink shadow-md shadow-cta/25 transition hover:brightness-105 focus-visible:ring-4 focus-visible:ring-cta/30 focus-visible:outline-none active:scale-95 disabled:cursor-wait disabled:opacity-80"
              >
                {status === 'loading' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{t.contact.loading}</span>
                  </>
                ) : (
                  <>
                    <span>{t.contact.submit}</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </>
                )}
              </button>
            </div>

            {error && (
              <p className="text-xs font-semibold text-brand" role="alert">
                {error}
              </p>
            )}
          </form>
        )}
      </Reveal>
    </section>
  );
}
