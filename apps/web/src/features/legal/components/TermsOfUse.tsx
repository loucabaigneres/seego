import { LEGAL } from '@/config/legal';
import { LegalLayout, LegalList, LegalSection, MailLink, PrivacyLink } from './LegalLayout';

/** Conditions générales d'utilisation of the web and mobile apps (accounts, trips, imports). */
export function TermsOfUse() {
  return (
    <LegalLayout
      title="Conditions générales d’utilisation"
      intro={
        <>
          <p>
            Les présentes conditions générales d’utilisation (CGU) encadrent l’utilisation de{' '}
            {LEGAL.siteName}, sur l’application web ({LEGAL.appHost}) et sur l’application mobile.
            En créant un compte ou en utilisant le service, tu acceptes ces CGU.
          </p>
          <p className="mt-3">
            {LEGAL.siteName} est édité par {LEGAL.publisher} ({LEGAL.legalForm.toLowerCase()}),{' '}
            {LEGAL.address}. Contact : <MailLink email={LEGAL.contactEmail} />.
          </p>
          <p className="mt-3 text-sm text-ink-muted">Version du {LEGAL.termsVersion}.</p>
        </>
      }
    >
      <LegalSection title="1. Le service">
        <p>
          {LEGAL.siteName} t’aide à préparer tes voyages : un questionnaire et des lieux à swiper
          pour cerner tes envies, la génération d’un itinéraire jour par jour, l’import de
          publications Instagram ou TikTok comme source d’inspiration, les voyages de groupe et
          l’export de ton itinéraire en PDF.
        </p>
        <p>
          Le service est gratuit pour toi. Certains liens de réservation sont des liens partenaires,
          qui peuvent rapporter une commission à {LEGAL.siteName} (voir la section 8). Le service est
          développé dans le cadre d’un projet étudiant et peut
          évoluer, être interrompu ou s’arrêter, notamment pour maintenance. Nous ferons notre
          possible pour te prévenir à l’avance d’un arrêt définitif.
        </p>
      </LegalSection>

      <LegalSection title="2. Âge minimum">
        <p>
          Tu dois avoir au moins 15 ans pour créer un compte. En dessous de cet âge, l’accord d’un
          titulaire de l’autorité parentale est nécessaire, conformément à la loi Informatique et
          Libertés.
        </p>
      </LegalSection>

      <LegalSection title="3. Ton compte">
        <p>
          Tu peux utiliser une partie de {LEGAL.siteName} sans compte : tes voyages sont alors
          rattachés à ton navigateur ou à ton téléphone et peuvent être perdus si tu effaces ses
          données. En créant un compte, tu les retrouves sur tous tes appareils.
        </p>
        <LegalList
          items={[
            'Les informations que tu fournis doivent être exactes, en particulier ton adresse e-mail.',
            'Tu es responsable de la confidentialité de ton mot de passe et de ce qui est fait depuis ton compte. Préviens-nous sans attendre si tu penses qu’il a été utilisé par quelqu’un d’autre.',
            'Un compte est personnel : un seul compte par personne, qui ne peut pas être cédé.',
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Voyages de groupe">
        <p>
          Quand tu crées un voyage de groupe, tu peux inviter d’autres personnes avec un lien ou un
          code. Les membres voient le nom des autres participants et le contenu du voyage partagé,
          et peuvent le modifier. Ne partage le lien ou le code qu’avec les personnes que tu
          souhaites inviter. Le créateur du voyage peut retirer un membre ou supprimer le voyage.
        </p>
      </LegalSection>

      <LegalSection title="5. Imports Instagram et TikTok">
        <p>
          Quand tu importes le lien d’une publication, {LEGAL.siteName} en récupère le contenu
          public pour en extraire les lieux mentionnés et les ajouter à ton espace. La publication
          reste la propriété de son auteur : {LEGAL.siteName} conserve le lien vers l’original et
          n’en fait pas d’autre usage que de t’aider à préparer ton voyage.
        </p>
        <p>
          N’importe que des publications publiques, que tu as le droit de consulter. Tu ne dois
          pas utiliser cette fonction pour collecter massivement des contenus ou contourner les
          conditions d’utilisation d’Instagram ou de TikTok.
        </p>
      </LegalSection>

      <LegalSection title="6. Bon usage">
        <p>En utilisant {LEGAL.siteName}, tu t’engages à ne pas :</p>
        <LegalList
          items={[
            'publier ou partager des contenus illicites, haineux, diffamatoires ou qui portent atteinte aux droits d’autrui (noms de voyages, notes, contenus partagés dans un groupe) ;',
            'tenter d’accéder aux comptes ou aux voyages d’autres personnes ;',
            'perturber le fonctionnement du service, par exemple par des requêtes automatisées en masse ;',
            'copier ou revendre le contenu du service.',
          ]}
        />
        <p>
          En cas de manquement, nous pouvons supprimer le contenu concerné et suspendre ou
          supprimer le compte, après t’avoir prévenu sauf en cas d’urgence ou d’abus manifeste.
        </p>
      </LegalSection>

      <LegalSection title="7. Itinéraires et informations indicatifs">
        <p>
          Les itinéraires, lieux, horaires, durées, distances et suggestions proposés par{' '}
          {LEGAL.siteName} sont donnés à titre indicatif. Ils sont générés automatiquement, en
          partie à l’aide d’une intelligence artificielle, et peuvent contenir des erreurs ou ne
          plus être à jour : un lieu peut être fermé, un tarif ou un horaire avoir changé.
        </p>
        <p>
          Vérifie les informations importantes (ouverture, réservation, accès, sécurité, formalités
          de voyage) auprès des sources officielles avant de partir. {LEGAL.siteName} ne vend
          aucune prestation de voyage et n’est pas une agence de voyage : les réservations que tu
          fais auprès de sites tiers relèvent des conditions de ces sites.
        </p>
      </LegalSection>

      <LegalSection title="8. Liens de réservation et liens partenaires">
        <p>
          Les fiches des lieux (hôtels, activités, restaurants) peuvent proposer un lien pour
          réserver sur un site tiers, par exemple Booking.com. Certains de ces liens sont des liens
          partenaires (affiliation) : si tu réserves après avoir cliqué dessus, {LEGAL.siteName}{' '}
          peut percevoir une commission de la part du site concerné ou de sa plateforme
          d’affiliation. Cela ne change rien au prix que tu paies.
        </p>
        <p>
          Ces commissions n’influencent ni le choix des lieux qui te sont proposés, ni leur ordre :
          les suggestions dépendent de tes réponses, de tes swipes et des caractéristiques des
          lieux. La réservation se fait directement sur le site tiers, selon ses propres conditions
          et sa politique de confidentialité ; {LEGAL.siteName} n’intervient pas dans la vente.
        </p>
      </LegalSection>

      <LegalSection title="9. Responsabilité">
        <p>
          {LEGAL.siteName} s’efforce d’assurer un service disponible et fiable, sans pouvoir le
          garantir. Dans les limites permises par la loi, {LEGAL.siteName} ne peut être tenu
          responsable des dommages indirects liés à l’utilisation du service, ni des décisions
          prises sur la base des itinéraires proposés. Les liens vers des sites tiers sont fournis
          pour ta commodité ; leur contenu n’engage pas {LEGAL.siteName}.
        </p>
      </LegalSection>

      <LegalSection title="10. Propriété intellectuelle">
        <p>
          Le nom {LEGAL.siteName}, le logo, l’interface et les textes du service appartiennent à
          leurs auteurs. Les photos proviennent notamment d’Unsplash et les fonds de carte
          d’OpenStreetMap (© les contributeurs d’OpenStreetMap). Tu gardes tous les droits sur
          les contenus que tu crées (noms de voyages, notes) ; tu nous autorises seulement à les
          enregistrer et à les afficher, à toi et aux membres de tes voyages de groupe, pour faire
          fonctionner le service.
        </p>
      </LegalSection>

      <LegalSection title="11. Données personnelles">
        <p>
          Le traitement de tes données est décrit dans notre{' '}
          <PrivacyLink>politique de confidentialité</PrivacyLink>.
        </p>
      </LegalSection>

      <LegalSection title="12. Suppression du compte">
        <p>
          Tu peux supprimer ton compte à tout moment, depuis les Paramètres de l’application mobile
          ou ton espace sur le site. Ton profil, tes préférences et tes inspirations sont alors
          effacés et ton compte est anonymisé. Tes voyages ne sont plus visibles mais restent
          enregistrés sans lien avec ton identité, comme le décrit la{' '}
          <PrivacyLink>politique de confidentialité</PrivacyLink>. Tu es retiré des voyages de
          groupe ; un voyage de groupe que tu as créé est confié à un autre membre s’il en reste,
          sinon il est supprimé comme tes autres voyages.
        </p>
      </LegalSection>

      <LegalSection title="13. Modification des CGU">
        <p>
          Nous pouvons modifier ces CGU, par exemple quand le service évolue. La date de version
          figure en haut de cette page. En cas de changement important, nous te prévenons par
          e-mail ou dans l’application au moins 15 jours avant son entrée en vigueur. Si tu
          n’acceptes pas les nouvelles conditions, tu peux supprimer ton compte ; continuer à
          utiliser le service ensuite vaut acceptation.
        </p>
      </LegalSection>

      <LegalSection title="14. Droit applicable et litiges">
        <p>
          Les présentes CGU sont régies par le droit français. En cas de difficulté, écris-nous
          d’abord à <MailLink email={LEGAL.contactEmail} /> pour trouver une solution amiable. À
          défaut, les tribunaux français sont compétents, sous réserve des règles protectrices
          dont tu bénéficies en tant que consommateur dans ton pays de résidence.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
