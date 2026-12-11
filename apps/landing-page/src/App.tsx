import { Analytics } from '@vercel/analytics/react';
import { ArrowRight } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { useEffect } from 'react';
import { BoardingPass } from './components/BoardingPass';
import { ConsentBanner } from './components/ConsentBanner';
import { ContactSection } from './components/ContactSection';
import { DeparturesBoard } from './components/DeparturesBoard';
import { Faq } from './components/Faq';
import { Footer } from './components/Footer';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { ScrollToTop } from './components/ScrollToTop';
import { SectionNav } from './components/SectionNav';
import { useI18n } from './i18n/context';
import { track } from './lib/analytics';
import { ROUTES } from './lib/legal';
import { useWaitlistStatus } from './lib/waitlist';
import { LegalNotice } from './pages/LegalNotice';
import { PrivacyPolicy } from './pages/PrivacyPolicy';
import { FeatureRail } from './sections/FeatureRail';
import { IntroHero } from './sections/IntroHero';
import { JourneyHero } from './sections/JourneyHero';
import { Manifesto } from './sections/Manifesto';
import { SurveySection } from './sections/SurveySection';
import { TakeoffReel } from './sections/TakeoffReel';
import { WebAppSection } from './sections/WebAppSection';
import { useSmoothScroll } from './sections/useSmoothScroll';

// Anchor ids stay in French whatever the language: they are in shared links and analytics.
const SECTION_IDS = [
  'top',
  'manifeste',
  'voyage',
  'escales',
  'webapp',
  'departs',
  'avis',
  'decollage',
  'faq',
  'embarquement',
  'contact',
] as const;

// No router: the site has only a handful of pages, and Vercel rewrites every path to
// index.html, so the current pathname is enough to pick the page (links do a full load).
const path = window.location.pathname.replace(/\/+$/, '') || ROUTES.home;
const isHome = path === ROUTES.home;
// On the legal pages the section anchors live on the home page.
const anchor = (id: string) => (isHome ? `#${id}` : `${ROUTES.home}#${id}`);

function Header() {
  const { t } = useI18n();
  return (
    <header className="fixed inset-x-0 top-0 z-50 flex h-18 items-center justify-center bg-background/80 px-5 backdrop-blur-md sm:px-8">
      <LanguageSwitcher className="absolute left-4 sm:left-8" />
      <a href={anchor('top')} className="group flex items-center gap-1.5">
        <span className="text-xl font-extrabold tracking-tight text-ink">Seego</span>
        <span className="h-2 w-2 rounded-full bg-cta transition group-hover:scale-125" />
      </a>
      {/* The logo stays centred; the language on the left, the call to action on the right */}
      <a
        href={anchor('embarquement')}
        onClick={() => track('header_cta_clicked')}
        className="group absolute right-4 inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-2 text-xs font-bold text-ink-inverse transition hover:bg-cta hover:text-ink sm:right-8 sm:px-4 sm:py-2.5"
      >
        {t.header.cta}
        <ArrowRight
          className="hidden h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 sm:block"
          aria-hidden="true"
        />
      </a>
    </header>
  );
}

/**
 * Seego landing page: smooth scroll, opening promise, scroll-lit manifesto, an interactive 3D globe,
 * sideways rail, web app, departures board, survey, plane window and boarding pass.
 */
function Home() {
  const { t } = useI18n();
  const { joinedEmail, markJoined } = useWaitlistStatus();
  const lenis = useSmoothScroll();

  useEffect(() => {
    document.title = t.meta.title;
  }, [t]);

  const sections = SECTION_IDS.map((id) => ({ id, label: t.sections[id] }));

  return (
    <>
      <main>
        <IntroHero joinedEmail={joinedEmail} onJoined={markJoined} />
        <Manifesto />
        <JourneyHero />
        <FeatureRail />
        <WebAppSection />
        <DeparturesBoard />
        <SurveySection />
        <TakeoffReel>
          <Faq />
        </TakeoffReel>
        <BoardingPass joinedEmail={joinedEmail} onJoined={markJoined} />
        <ContactSection />
      </main>
      <Footer />
      <SectionNav sections={sections} />
      <ScrollToTop
        onScrollTop={() =>
          lenis.current
            ? lenis.current.scrollTo(0, { duration: 1.8 })
            : window.scrollTo({ top: 0, behavior: 'smooth' })
        }
      />
    </>
  );
}

function LegalPage() {
  return (
    <>
      {/* The header is fixed: push the page below it */}
      <main className="pt-18">
        {path === ROUTES.legalNotice ? <LegalNotice /> : <PrivacyPolicy />}
      </main>
      <Footer />
      <ScrollToTop />
    </>
  );
}

const LEGAL_PATHS: string[] = [ROUTES.privacy, ROUTES.legalNotice];

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen overflow-x-clip bg-background">
        <Header />
        {LEGAL_PATHS.includes(path) ? <LegalPage /> : <Home />}
        <ConsentBanner />
        <Analytics />
      </div>
    </MotionConfig>
  );
}
