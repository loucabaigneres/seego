import { LegalLayout, LegalList, LegalSection, MailLink } from '../../components/legal/LegalLayout';
import { analyticsEnabled, resetConsent } from '../../lib/analytics';
import { LEGAL, ROUTES } from '../../lib/legal';

/** English translation of the privacy policy; the French version (PrivacyPolicyFr) prevails. */
export function PrivacyPolicyEn() {
  return (
    <LegalLayout
      title="Privacy policy"
      intro={
        <>
          <p>
            This page explains what data {LEGAL.siteName} collects on{' '}
            <a href={ROUTES.home} className="font-semibold text-ink underline underline-offset-2">
              {LEGAL.siteUrl.replace('https://', '')}
            </a>
            , why, how long it is kept and how to exercise your rights, in accordance with the
            General Data Protection Regulation (GDPR) and the French Data Protection Act (loi
            Informatique et Libertés).
          </p>
          <p className="mt-3">
            The web app ({LEGAL.appUrl.replace('https://', '')}) has its own{' '}
            <a
              href={`${LEGAL.appUrl}${ROUTES.privacy}`}
              className="font-semibold text-ink underline underline-offset-2"
            >
              privacy policy
            </a>{' '}
            (in French), which covers accounts and trips.
          </p>
          <p className="mt-3 text-sm text-ink-muted">
            This English version is provided for convenience. In case of discrepancy, the French
            version prevails.
          </p>
        </>
      }
    >
      <LegalSection title="1. Data controller">
        <p>
          The data controller is {LEGAL.publisher.en}, {LEGAL.address}. For any question about your
          data, write to us at <MailLink email={LEGAL.contactEmail} />.
        </p>
      </LegalSection>

      <LegalSection title="2. Data collected">
        <p>
          <strong>Waitlist.</strong> When you sign up to be notified of the launch, we record:
        </p>
        <LegalList
          items={[
            'your e-mail address;',
            'the date you signed up and the text of the notice shown under the form when you sent it, so that your consent can be proven;',
            'information about where your visit came from: campaign parameters in the URL (utm_source, utm_medium, utm_campaign, utm_term, utm_content), referring page (referrer), address of the sign-up page and the form used.',
          ]}
        />
        <p>
          <strong>Audience measurement.</strong> If you accept it through the dedicated banner, we
          measure how the page is used with PostHog (page views, clicks, technical information about
          the browser and device).
        </p>
        <p>
          Until you answer the banner, PostHog only counts page views anonymously (with where visits
          come from and technical information), with no cookie and nothing stored on your device.
          Your browser is recognised for one day from a fingerprint computed by PostHog (IP address
          and browser, renewed every day). If you decline, PostHog stops measuring altogether. We also use Vercel Web
          Analytics, which provides aggregated traffic statistics without setting any cookie.
        </p>
        <p>Your e-mail address is never passed on to the audience measurement tools.</p>
        <p>
          Your IP address is only used to limit abuse (no more than a few sign-ups a minute from the
          same address): it is kept in memory for one minute and is not stored with your sign-up.
        </p>
      </LegalSection>

      <LegalSection title="3. Purposes and legal bases">
        <LegalList
          items={[
            <>
              <strong>Notifying you of the app launch</strong> and sending you a sign-up
              confirmation e-mail: based on your consent, given by submitting the form, under which a notice links to this page.
            </>,
            <>
              <strong>Understanding where our sign-ups come from</strong> (effectiveness of our
              campaigns and forms): based on our legitimate interest in measuring our communication
              efforts.
            </>,
            <>
              <strong>Measuring and improving the page’s audience</strong> with PostHog: based on
              your consent, which you can withdraw at any time.
            </>,
            <>
              <strong>Counting page views anonymously and without cookies</strong>, until you
              answer the banner: legitimate interest in knowing how much Seego is visited and which
              channels make it known. You can object by declining.
            </>,
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Recipients and processors">
        <p>
          Your data is neither sold nor rented. It is only accessible to the Seego team and to the
          following technical providers, acting on our behalf:
        </p>
        <LegalList
          items={[
            <>
              <strong>Vercel Inc.</strong> (United States): website hosting and aggregated traffic
              statistics.
            </>,
            <>
              <strong>Render Services, Inc.</strong> (United States): API hosting.
            </>,
            <>
              <strong>Supabase, Inc.</strong>: hosting of the database where the waitlist is stored, in the West Europe (Paris) region.
            </>,
            <>
              <strong>Resend</strong> (United States): sending e-mails (sign-up confirmation, launch
              announcement).
            </>,
            <>
              <strong>PostHog</strong>: audience measurement, with data hosted in the European
              Union: detailed measurement if you have consented, anonymous page view count until you
              answer, nothing if you decline.
            </>,
          ]}
        />
      </LegalSection>

      <LegalSection title="5. Transfers outside the European Union">
        <p>
          Some providers are based in the United States. These transfers are governed by the
          European Commission’s standard contractual clauses and, where applicable, by the EU–US
          Data Privacy Framework to which these providers adhere.
        </p>
      </LegalSection>

      <LegalSection title="6. Retention period">
        <LegalList
          items={[
            'Waitlist: until you unsubscribe, and at most 3 years after our last contact with you.',
            'PostHog audience measurement data: 13 months maximum.',
            'Your cookie choice: 6 months, after which we will ask you again.',
          ]}
        />
      </LegalSection>

      <LegalSection title="7. Cookies and local storage">
        <p>
          No audience measurement cookie is set without your consent: until you click “Accept”,
          PostHog sets nothing on your device and only does the anonymous count described above,
          which stops if you decline. Only your choice is then stored. Declining is as easy as accepting.
        </p>
        <p>
          The website also stores, in your browser’s session storage, the address you have just
          signed up with, to show you the confirmation. This information is erased when you close
          the tab and is never sent to a third party.
        </p>
        <p>
          If you change the website’s language, this choice is saved in your browser’s local storage
          so it is kept for your next visits. It is only used to show the website in that language.
        </p>
        {analyticsEnabled && (
          <p>
            You can change your choice at any time:{' '}
            <button
              type="button"
              onClick={resetConsent}
              className="cursor-pointer font-semibold text-ink underline decoration-accent/50 underline-offset-2 hover:decoration-accent"
            >
              manage cookies
            </button>
            .
          </p>
        )}
      </LegalSection>

      <LegalSection title="8. Your rights">
        <p>You have the following rights over your data at any time:</p>
        <LegalList
          items={[
            'right of access and rectification;',
            'right to erasure (removal from the waitlist);',
            'right to object and to restriction of processing;',
            'right to data portability;',
            'right to withdraw your consent, without affecting processing already carried out;',
            'right to set guidelines for what happens to your data after your death.',
          ]}
        />
        <p>
          To exercise them, write to us at <MailLink email={LEGAL.contactEmail} />. We will reply
          within one month.
        </p>
        <p>
          If you believe your rights are not being respected, you can lodge a complaint with the
          CNIL, the French data protection authority (
          <a
            href="https://www.cnil.fr/fr/plaintes"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-ink underline underline-offset-2"
          >
            cnil.fr
          </a>
          ).
        </p>
      </LegalSection>

      <LegalSection title="9. Security">
        <p>
          Exchanges with the website are encrypted (HTTPS) and access to the database is restricted
          to the people who need it to run the service.
        </p>
      </LegalSection>

      <LegalSection title="10. Changes">
        <p>
          We may update this policy, in particular when the app launches. The date of the last
          update is shown at the top of this page.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
