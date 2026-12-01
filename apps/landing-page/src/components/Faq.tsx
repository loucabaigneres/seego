import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n/context';
import { fr } from '../i18n/messages/fr';
import { track } from '../lib/analytics';
import { Reveal } from './Reveal';

/** FAQ with frosted cards, made to scroll over the sky photo of the take-off section. */
export function Faq() {
  const { t } = useI18n();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq">
      <div className="mx-auto max-w-3xl px-5 py-20 sm:px-6 lg:py-24">
        <Reveal className="mx-auto w-fit rounded-3xl bg-background/70 px-8 py-6 text-center shadow-lg shadow-ink/10 backdrop-blur-md">
          <h2 className="text-3xl font-display font-normal tracking-tight text-ink sm:text-4xl">
            {t.faq.title}
          </h2>
          <p className="mt-3 text-base text-ink-muted">{t.faq.subtitle}</p>
        </Reveal>

        <div className="mt-10 space-y-3">
          {t.faq.items.map((item, index) => {
            const open = openIndex === index;
            return (
              <Reveal
                key={index}
                delay={index * 70}
                className={`overflow-hidden rounded-2xl border bg-background/80 shadow-lg shadow-ink/10 backdrop-blur-md ${
                  open ? 'border-cta/30' : 'border-background/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    // Reported in French whatever the language, so the dashboards keep one entry per question.
                    const question = fr.faq.items[index]?.question ?? item.question;
                    if (!open) track('faq_opened', { question, index: index + 1 });
                    setOpenIndex(open ? null : index);
                  }}
                  aria-expanded={open}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="text-sm font-bold text-ink sm:text-base">{item.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-brand transition-transform duration-300 ${
                      open ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                <div
                  className={`grid transition-all duration-300 ease-out ${
                    open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-5 pb-4 text-sm leading-relaxed text-ink-muted">
                      {item.answer}
                    </p>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
