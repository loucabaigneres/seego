import { LEGAL } from '@/config/legal';
import { analyticsEnabled, resetConsent } from '@/lib/analytics';
import { LegalLayout, LegalList, LegalSection, MailLink, TermsLink } from './LegalLayout';

export function PrivacyPolicy() {
  return (
    <LegalLayout
      title="Politique de confidentialité"
      intro={
        <p>
          Cette page explique quelles données {LEGAL.siteName} traite quand tu utilises
          l’application web ({LEGAL.appHost}), pourquoi, combien de temps elles sont conservées et
          comment exercer tes droits, conformément au Règlement général sur la protection des
          données (RGPD) et à la loi Informatique et Libertés.
        </p>
      }
    >
      <LegalSection title="1. Responsable du traitement">
        <p>
          Le responsable du traitement est {LEGAL.publisher}, {LEGAL.address}. Pour toute question
          relative à tes données, écris-nous à <MailLink email={LEGAL.contactEmail} />.
        </p>
      </LegalSection>

      <LegalSection title="2. Données collectées">
        <p>
          <strong>Sans compte.</strong> Tu peux utiliser Seego sans t’inscrire. Ton navigateur
          reçoit alors un identifiant invité aléatoire, auquel sont rattachés tes réponses au
          questionnaire et aux questions posées avant le swipe (mois, durée, budget, ville de
          départ), tes swipes (lieux aimés ou passés, temps passé sur chaque carte, détails
          ouverts), qui servent à trouver ta destination, et tes voyages. Si tu crées un compte
          ensuite, ces données y sont transférées.
        </p>
        <p>
          <strong>Ton compte.</strong> Ton nom, ton adresse e-mail, ton mot de passe (enregistré
          uniquement sous forme chiffrée, jamais en clair), la date de création du compte et la
          confirmation de ton adresse e-mail.
        </p>
        <p>
          <strong>Tes sessions.</strong> À chaque connexion, nous enregistrons l’adresse IP et le
          navigateur utilisés, pour sécuriser ton compte. Ils sont conservés avec la session et
          effacés quand tu te déconnectes ou supprimes ton compte.
        </p>
        <p>
          <strong>Tes voyages.</strong> Tes préférences de voyage (paysages, ambiances, climats,
          avec qui tu voyages), les lieux que tu aimes ou passes en swipant, et les voyages que tu
          configures : destination, dates, nombre de voyageurs, itinéraire et activités.
        </p>
        <p>
          <strong>Les voyages de groupe.</strong> Quand tu crées ou rejoins un voyage de groupe, les
          autres membres voient ton nom et le contenu du voyage partagé.
        </p>
        <p>
          <strong>Les inspirations importées.</strong> Quand tu colles le lien d’une publication
          Instagram ou TikTok, nous récupérons son contenu public (texte, hashtags, sous-titres,
          image) pour en extraire les lieux, puis nous enregistrons le lien et le résultat dans ton
          espace.
        </p>
        <p>
          <strong>Mesure d’audience.</strong> Si tu l’acceptes via le bandeau prévu à cet effet,
          nous mesurons l’utilisation de l’application avec PostHog (pages vues, étapes du parcours,
          informations techniques sur le navigateur et l’appareil). Une fois connecté, ces
          statistiques sont rattachées à l’identifiant technique de ton compte, jamais à ton nom ni
          à ton adresse e-mail. Nous conservons aussi la provenance de ta première visite
          (paramètres de campagne présents dans l’URL, comme utm_source, domaine du site d’origine
          et page d’arrivée) pour savoir quels canaux font connaître Seego.
        </p>
        <p>
          Avec ce même accord, PostHog peut aussi enregistrer certaines sessions de navigation
          (replay) : les pages affichées, les clics et les défilements, pour comprendre où le
          parcours bloque. Tout ce que tu tapes dans les champs de saisie (e-mail, mot de passe,
          noms, liens importés…) est masqué avant l’envoi et n’est jamais enregistré. Aucun replay
          n’a lieu sans ton accord.
        </p>
        <p>
          Tant que tu n’as pas répondu au bandeau, PostHog compte seulement les pages vues de façon
          anonyme, avec leur provenance et des informations techniques, sans cookie ni stockage sur
          ton appareil. Ton navigateur est reconnu le temps d’une journée à partir d’une empreinte
          calculée par PostHog (adresse IP et navigateur, renouvelée chaque jour). Cette mesure
          n’est jamais rattachée à ton compte et ne comprend aucun enregistrement de navigation. Si
          tu refuses, PostHog ne mesure plus rien. Nous utilisons aussi Vercel Web Analytics, qui
          fournit des statistiques de fréquentation agrégées sans déposer de cookie.
        </p>
        <p>
          Dans l’application mobile, rien n’est mesuré sans ton accord, pas même de façon anonyme.
          Si tu acceptes, PostHog mesure les écrans vus, les étapes du parcours, les ouvertures de
          l’application et des informations techniques sur l’appareil, sans replay. Une fois
          connecté, ces statistiques sont rattachées à l’identifiant technique de ton compte.
        </p>
        <p>
          <strong>Erreurs techniques.</strong> Quand une erreur survient dans l’application, nous
          enregistrons un rapport technique : description de l’erreur, page ou écran concerné (sans
          les paramètres de l’adresse), navigateur ou appareil, système d’exploitation et version de
          l’application. Si tu es connecté, il est rattaché à l’identifiant technique de ton compte,
          jamais à ton nom ni à ton adresse e-mail. Ton adresse IP n’est pas conservée.
        </p>
      </LegalSection>

      <LegalSection title="3. Finalités et bases légales">
        <LegalList
          items={[
            <>
              <strong>Fournir le service</strong> (questionnaire, swipe, création d’itinéraires,
              voyages de groupe, import d’inspirations, export PDF) et{' '}
              <strong>gérer ton compte</strong> (inscription, confirmation de l’e-mail,
              réinitialisation du mot de passe) : exécution du contrat qui nous lie quand tu
              utilises Seego, décrit dans nos{' '}
              <TermsLink>conditions générales d’utilisation</TermsLink>.
            </>,
            <>
              <strong>Analyser l’usage de Seego et l’améliorer</strong> (destinations les plus
              choisies, qualité des itinéraires) à partir des voyages que tu supprimes et qui
              restent enregistrés 24 mois, puis sont anonymisés : intérêt légitime, avec des données
              limitées (tes informations de santé et d’alimentation sont effacées dès la suppression
              du voyage). Tu peux t’y opposer en nous contactant, ton voyage est alors effacé.
            </>,
            <>
              <strong>Sécuriser les comptes</strong> et prévenir les abus : intérêt légitime.
            </>,
            <>
              <strong>Mesurer et améliorer l’application</strong> avec PostHog (statistiques et
              replay de sessions) : ton consentement, que tu peux retirer à tout moment.
            </>,
            <>
              <strong>Compter les pages vues de façon anonyme et sans cookie</strong>, tant que tu
              n’as pas répondu au bandeau : intérêt légitime à connaître la fréquentation de Seego
              et les canaux qui le font connaître. Tu peux t’y opposer en refusant.
            </>,
            <>
              <strong>Détecter et corriger les erreurs techniques</strong> avec Sentry : intérêt
              légitime à assurer le bon fonctionnement de Seego.
            </>,
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Destinataires et sous-traitants">
        <p>
          Tes données ne sont ni vendues ni louées. Elles sont accessibles uniquement à l’équipe
          Seego et aux prestataires techniques suivants, qui agissent pour notre compte :
        </p>
        <LegalList
          items={[
            <>
              <strong>Vercel Inc.</strong> (États-Unis) : hébergement de l’application web et
              statistiques de fréquentation agrégées.
            </>,
            <>
              <strong>Render Services, Inc.</strong> (États-Unis) : hébergement de l’API.
            </>,
            <>
              <strong>Supabase, Inc.</strong> : hébergement de la base de données, dans la région
              Europe de l’Ouest (Paris).
            </>,
            <>
              <strong>Resend</strong> (États-Unis) : envoi des e-mails (code de confirmation,
              réinitialisation du mot de passe).
            </>,
            <>
              <strong>Mistral AI</strong> (France, modèle d’IA Mistral) : analyse du contenu public
              des publications que tu importes. Seul ce contenu lui est transmis, jamais les
              informations de ton compte.
            </>,
            <>
              <strong>PostHog</strong> : mesure d’audience et replay de sessions, avec un
              hébergement des données dans l’Union européenne : mesure détaillée si tu y as
              consenti, comptage anonyme des pages vues tant que tu n’as pas répondu, rien si tu
              refuses.
            </>,
            <>
              <strong>Functional Software, Inc. (Sentry)</strong> (États-Unis) : suivi des erreurs
              techniques, avec un hébergement des données dans l’Union européenne.
            </>,
          ]}
        />
        <p>
          Pour afficher les cartes et les photos, ton navigateur charge directement des contenus
          depuis OpenStreetMap et Unsplash, qui reçoivent à cette occasion ton adresse IP.
        </p>
      </LegalSection>

      <LegalSection title="5. Transferts hors de l’Union européenne">
        <p>
          Certains prestataires sont établis aux États-Unis : Vercel, Render, Resend et Sentry. Ces
          transferts sont encadrés par les clauses contractuelles types de la Commission européenne
          et, le cas échéant, par le Data Privacy Framework UE–États-Unis auquel ces prestataires
          adhèrent.
        </p>
      </LegalSection>

      <LegalSection title="6. Durée de conservation">
        <LegalList
          items={[
            'Compte, préférences (réponses au questionnaire), swipes et inspirations : tant que ton compte existe. Ils sont effacés quand tu demandes sa suppression.',
            'Voyages que tu supprimes : ils ne sont plus visibles, ni par toi ni par les membres du groupe, mais restent enregistrés 24 mois à compter de leur suppression pour analyser l’usage de Seego (voir la section 3). Les informations de santé et d’alimentation sont effacées dès la suppression du voyage. Tant que ton compte existe, le voyage reste rattaché à lui. Au bout de 24 mois, le voyage est anonymisé : ce qui peut te relier à lui (titre, textes libres, âges, participants, documents, identifiant) est effacé et les dates sont ramenées au mois. Il ne reste que des informations générales (destination, durée, intensité, nombre de personnes, lieux visités), sans aucun lien avec toi, conservées sans limite de durée pour les statistiques.',
            'Quand tu supprimes ton compte : ton compte est anonymisé (nom, adresse e-mail, photo et informations de connexion effacés) et tes voyages conservés sont détachés de toi, sans plus aucun lien avec ton compte ni avec ton profil de mesure d’audience. Un lieu que tu as importé et ajouté à un voyage reste avec ce voyage, lui aussi sans lien avec toi.',
            'Sauvegardes de la base de données : 30 jours. Après la suppression de ton compte, tes données peuvent y rester jusqu’à 30 jours, chiffrées et utilisées seulement pour restaurer le service en cas d’incident ; si une sauvegarde est restaurée, ton compte est supprimé et anonymisé à nouveau avant la remise en service.',
            'Session de connexion : elle expire après 7 jours sans utilisation. L’adresse IP et le navigateur enregistrés avec elle sont effacés à ta déconnexion ou à la suppression de ton compte.',
            'Codes de confirmation envoyés par e-mail : 10 minutes.',
            'Données de mesure d’audience PostHog : 13 mois maximum ; enregistrements de sessions (replay) : 30 jours maximum.',
            'Rapports d’erreurs techniques (Sentry) : 90 jours maximum.',
            'Ton choix concernant les cookies : 6 mois, après quoi nous te le redemanderons.',
          ]}
        />
      </LegalSection>

      <LegalSection title="7. Cookies et stockage local">
        <p>
          Certains éléments sont indispensables au fonctionnement de l’application et ne
          nécessitent pas ton accord : le cookie de session qui te garde connecté, et
          l’identifiant invité enregistré dans le stockage local de ton navigateur. Si tu arrives
          par le lien de parrainage d’un inscrit, son code y est aussi gardé, 30 jours au plus, le
          temps que tu crées ton compte.
        </p>
        <p>
          Aucun cookie de mesure d’audience n’est déposé sans ton accord : tant que tu n’as pas
          cliqué sur « Accepter », PostHog ne dépose rien sur ton appareil et se limite au comptage
          anonyme décrit plus haut, qui s’arrête si tu refuses. Seul ton choix est alors enregistré.
          Refuser est aussi simple qu’accepter.
        </p>
        <p>
          Quand tu ouvres un lien de réservation, tu quittes {LEGAL.siteName} pour un site tiers.
          Ce site et, pour un lien partenaire, sa plateforme d’affiliation (par exemple CJ
          Affiliate pour Booking.com) peuvent déposer leurs propres cookies, notamment pour savoir
          que tu viens de {LEGAL.siteName}, selon leur propre politique de confidentialité. Nous ne
          leur transmettons aucune donnée te concernant et ne recevons pas ton identité en retour :
          seulement le montant des commissions.
        </p>
        <p>
          Dans l’application mobile, il n’y a pas de cookie : si tu acceptes la mesure d’audience,
          PostHog enregistre un identifiant dans le stockage de l’application. Ton choix se modifie
          à tout moment depuis l’onglet Profil, ou dans les Paramètres si tu es connecté.
        </p>
        {analyticsEnabled && (
          <p>
            Tu peux modifier ton choix à tout moment :{' '}
            <button
              type="button"
              onClick={resetConsent}
              className="cursor-pointer font-semibold text-ink underline decoration-accent/50 underline-offset-2 hover:decoration-accent"
            >
              gérer mes cookies
            </button>
            .
          </p>
        )}
      </LegalSection>

      <LegalSection title="8. Tes droits">
        <p>Tu disposes à tout moment des droits suivants sur tes données :</p>
        <LegalList
          items={[
            'droit d’accès et de rectification (ton nom est modifiable depuis ton espace) ;',
            'droit à l’effacement : tu peux supprimer ton compte toi-même, depuis les Paramètres de l’app ou de ton espace sur le site ;',
            'droit d’opposition et de limitation du traitement ;',
            'droit à la portabilité ;',
            'droit de retirer ton consentement, sans que cela remette en cause les traitements déjà effectués ;',
            'droit de définir des directives sur le sort de tes données après ton décès.',
          ]}
        />
        <p>
          Pour les exercer, écris-nous à <MailLink email={LEGAL.contactEmail} /> depuis l’adresse
          associée à ton compte. Nous te répondrons dans un délai d’un mois.
        </p>
        <p>
          Si tu estimes que tes droits ne sont pas respectés, tu peux introduire une réclamation
          auprès de la CNIL (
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

      <LegalSection title="9. Sécurité">
        <p>
          Les échanges avec l’application sont chiffrés (HTTPS), les mots de passe sont hachés, les
          sauvegardes de la base de données sont chiffrées et l’accès à la base de données est
          réservé aux personnes qui en ont besoin pour faire fonctionner le service.
        </p>
      </LegalSection>

      <LegalSection title="10. Modifications">
        <p>
          Nous pouvons faire évoluer cette politique avec l’application. La date de dernière mise à
          jour figure en haut de cette page.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
