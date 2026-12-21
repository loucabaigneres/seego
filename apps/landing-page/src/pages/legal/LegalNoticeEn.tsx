import { LegalLayout, LegalSection, MailLink } from '../../components/legal/LegalLayout';
import { LEGAL, ROUTES } from '../../lib/legal';

/** English translation of the legal notice; the French version (LegalNoticeFr) prevails. */
export function LegalNoticeEn() {
  return (
    <LegalLayout
      title="Legal notice"
      intro={
        <>
          <p>
            In accordance with article 6 of French law no. 2004-575 of 21 June 2004 on confidence in
            the digital economy (LCEN), here is the information about the publisher and the host of
            the website {LEGAL.siteUrl.replace('https://', '')}.
          </p>
          <p className="mt-3 text-sm text-ink-muted">
            This English version is provided for convenience. In case of discrepancy, the French
            version prevails.
          </p>
        </>
      }
    >
      <LegalSection title="Publisher">
        <p>
          {LEGAL.publisher.en}
          <br />
          {LEGAL.legalForm.en}
          <br />
          {LEGAL.address}
          <br />
          {LEGAL.registration.en}
          <br />
          Phone: {LEGAL.phone}
          <br />
          Contact: <MailLink email={LEGAL.contactEmail} />
        </p>
      </LegalSection>

      <LegalSection title="Publication director">
        <p>{LEGAL.publicationDirector.en}</p>
      </LegalSection>

      <LegalSection title="Hosting">
        <p>
          The website is hosted by <strong>Vercel Inc.</strong>, 440 N Barranca Ave #4133, Covina,
          CA 91723, United States (vercel.com).
        </p>
        <p>
          The API is hosted by <strong>Render Services, Inc.</strong> (render.com) and the database
          by <strong>Supabase, Inc.</strong> (supabase.com).
        </p>
      </LegalSection>

      <LegalSection title="Intellectual property">
        <p>
          All content on this website (text, logo, visuals, app mock-ups) is the property of{' '}
          {LEGAL.siteName}, unless stated otherwise. Any full or partial reproduction or
          representation without prior permission is prohibited.
        </p>
      </LegalSection>

      <LegalSection title="Personal data">
        <p>
          Information about how your data is collected and processed can be found in our{' '}
          <a
            href={ROUTES.privacy}
            className="font-semibold text-ink underline decoration-accent/50 underline-offset-2 hover:decoration-accent"
          >
            privacy policy
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Liability">
        <p>
          {LEGAL.siteName} strives to provide accurate information but cannot guarantee that it is
          free of errors. The features presented relate to an app still in development and may
          change before launch.
        </p>
      </LegalSection>

      <LegalSection title="Governing law">
        <p>
          This legal notice is governed by French law. In the event of a dispute, and failing an
          amicable resolution, the French courts have jurisdiction.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
