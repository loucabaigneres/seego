/**
 * French copy, the reference: its shape is the `Messages` type every other language must fill.
 * Addresses the visitor with "tu". Legal pages are full documents per language (src/pages/legal).
 */
export const fr = {
  meta: {
    title: 'Seego — Le voyage spontané arrive sur mobile',
    description:
      "Seego transforme la recherche de voyage en jeu : swipe les lieux que tu aimes, on construit ton itinéraire. L'application mobile arrive bientôt, rejoins la liste d'attente.",
  },
  header: {
    cta: 'Me prévenir',
    language: 'Langue',
  },
  sections: {
    top: 'Accueil',
    manifeste: 'Manifeste',
    voyage: 'Le voyage',
    escales: 'L’app',
    webapp: 'La webapp',
    departs: 'Départs',
    avis: 'Ton avis',
    decollage: 'Décollage',
    faq: 'FAQ',
    embarquement: 'Embarquement',
  },
  sectionNav: { label: 'Sections de la page' },
  scrollToTop: 'Remonter en haut de la page',
  intro: {
    eyebrow: 'L’application mobile arrive bientôt',
    title: ['Ton prochain', 'voyage, en un'],
    titleAccent: 'swipe.',
    scroll: 'Scroll pour décoller',
    cards: {
      lisbon: {
        country: 'Portugal',
        city: 'Lisbonne',
        alt: 'Deux tramways jaunes dans une rue de Lisbonne',
      },
      rome: { country: 'Italie', city: 'Rome', alt: 'Le Colisée de Rome au crépuscule' },
      santorini: { country: 'Grèce', city: 'Santorin', alt: 'Oia, Santorin, au crépuscule' },
    },
  },
  waitlist: {
    emailLabel: 'Adresse e-mail',
    placeholder: 'ton@email.com',
    submit: 'Me prévenir',
    loading: 'Un instant…',
    invalidEmail: 'Hmm, cette adresse e-mail ne semble pas valide.',
    serverError: 'Oups, un souci est survenu. Réessaie dans un instant.',
    joinedTitle: 'Tu es sur la liste !',
    // The e-mail address sits between these two parts.
    joinedBefore: 'On prévient',
    joinedAfter: 'dès que l’app mobile sort.',
  },
  manifesto: {
    label: 'Manifeste',
    text: 'Trente onglets ouverts, des heures de comparatifs, et toujours pas de billet. Seego transforme la recherche en jeu : tu swipes ce qui te fait vibrer, on trace la route.',
  },
  journey: {
    logbook: 'Carnet de vol',
    stop: 'Escale',
    cta: 'Embarquer avec Seego',
    // Compass letter for longitudes west of Greenwich.
    west: 'O',
    stops: {
      paris: {
        name: 'Paris',
        country: 'France',
        tagline: 'Point de départ. Tu swipes, on trace la route.',
      },
      lisbon: {
        name: 'Lisbonne',
        country: 'Portugal',
        tagline: 'Tramway 28, miradouros et pastéis de nata.',
      },
      reykjavik: {
        name: 'Reykjavik',
        country: 'Islande',
        tagline: 'Aurores boréales et lagons qui fument.',
      },
      rome: {
        name: 'Rome',
        country: 'Italie',
        tagline: 'Colisée, ruelles du Trastevere et gelato.',
      },
    },
  },
  features: {
    label: 'L’app',
    title: ['Trois escales,', 'un voyage.'],
    intro: 'Ce qui t’attend sur l’app, du premier swipe jusqu’à l’arrivée.',
    stop: 'Escale',
    swipe: {
      title: 'Swipe & découvre',
      description:
        'Oublie les 30 onglets ouverts. Swipe à droite les destinations et activités qui te font envie, à gauche le reste.',
    },
    itinerary: {
      title: 'Itinéraire personalisé',
      description:
        'À partir de tes coups de cœur, Seego assemble un itinéraire jour par jour, optimisé et prêt à partir.',
      alt: 'Le Colisée à Rome au crépuscule',
    },
    pocket: {
      title: 'Dans ta poche',
      description:
        'Carte, planning et inspirations hors-ligne. Tout ton voyage t’accompagne, où que tu sois.',
      alt: 'Deux tramways jaunes dans une rue de Lisbonne',
    },
  },
  phone: {
    added: 'Ajouté au voyage',
    addedPlace: 'Oia · Santorin',
    itinerary: 'Itinéraire',
    itineraryDay: 'Jour 2 · 4 étapes',
    tab: 'Découverte',
    like: 'J’adore',
    country: 'Grèce',
    city: 'Santorin',
    caption: 'Coucher de soleil sur Oia, ruelles blanches et caldeira.',
    alt: 'Maisons blanches et bleues de Santorin au crépuscule',
  },
  webapp: {
    label: 'La webapp',
    title: ['Pas envie d’attendre ?', 'Swipe dès maintenant.'],
    intro:
      'L’app mobile arrive bientôt, mais Seego tourne déjà sur le web. Trouve ta prochaine escapade depuis ton navigateur, sans rien installer.',
    guide: {
      title: 'Guide-moi',
      text: '4 questions express (ambiance, météo, compagnie) pour cibler les meilleures propositions.',
    },
    surprise: {
      title: 'Surprends-moi',
      text: 'Envie d’explorer sans filtre ? Swipe directement les lieux de nos destinations phares.',
    },
    cta: 'Ouvrir la webapp',
    mockup: {
      prompt: 'Like ce qui te fait envie',
      alt: 'Le Colisée de Rome au crépuscule, carte à swiper dans la webapp',
      place: 'Rome · Italie',
      title: 'Le Colisée',
      shortcuts: '← Passer · → J’adore · Espace : ma destination',
    },
  },
  departures: {
    badge: 'Inspirations du moment',
    title: 'Prochains départs.',
    subtitle: 'Les destinations qui font swiper la communauté en ce moment.',
    columns: { flight: 'Vol', destination: 'Destination', time: 'Heure', status: 'Statut' },
    // Upper-case, like on a real departures board.
    cities: {
      lisbon: 'LISBONNE',
      rome: 'ROME',
      barcelona: 'BARCELONE',
      reykjavik: 'REYKJAVIK',
      prague: 'PRAGUE',
    },
    countries: {
      lisbon: 'Portugal',
      rome: 'Italie',
      barcelona: 'Espagne',
      reykjavik: 'Islande',
      prague: 'Tchéquie',
    },
    statuses: {
      boarding: 'EMBARQUEMENT',
      onTime: 'À L’HEURE',
      favourite: 'COUP DE CŒUR',
      trending: 'TENDANCE',
    },
  },
  survey: {
    label: 'Ton avis',
    title: ['Aide-nous à', 'tracer la route.'],
    intro:
      'Quelques questions sur ta façon de préparer tes voyages. Tes réponses décident de ce qu’on construit en premier dans l’app.',
    cta: 'Répondre au questionnaire',
    duration: '3 minutes, anonyme',
    qrAlt: 'QR code vers le questionnaire Seego',
    tag: 'Bagage cabine',
    shareMobile: 'Fais-le scanner à tes potes de voyage.',
    shareDesktop: 'Plus à l’aise sur ton téléphone ? Scanne et réponds dans le métro.',
  },
  takeoff: {
    alt: 'Aile d’avion au-dessus d’une mer de nuages, vue d’un hublot',
    left: 'Prêt à',
    right: 'partir ?',
  },
  faq: {
    title: 'Questions fréquentes',
    subtitle: 'Tout ce qu’il faut savoir avant le lancement.',
    items: [
      {
        question: 'Quand sort l’application ?',
        answer:
          'On vise un lancement très bientôt sur iOS et Android. Inscris-toi avec ton e-mail pour être prévenu en premier le jour du lancement.',
      },
      {
        question: 'Combien coûte Seego ?',
        answer:
          'L’application sera gratuite au lancement : tu pourras découvrir des destinations et composer ton itinéraire sans rien payer.',
      },
      {
        question: 'Comment fonctionne le swipe ?',
        answer:
          'Tu swipes à droite les lieux et activités qui te plaisent, à gauche le reste. À partir de tes coups de cœur, Seego assemble automatiquement un itinéraire jour par jour.',
      },
      {
        question: 'Sur quelles plateformes sera-t-elle disponible ?',
        answer: 'Seego arrive sur iOS et Android dès le lancement.',
      },
      {
        question: 'Que faites-vous de mon e-mail ?',
        answer:
          'On l’utilise uniquement pour te prévenir du lancement et te tenir au courant des nouveautés. Pas de spam, et tu peux te désinscrire à tout moment.',
      },
    ],
  },
  boardingPass: {
    title: 'Carte d’embarquement',
    airline: 'Seego Air',
    from: 'Paris',
    to: 'Ton prochain swipe',
    fields: [
      { label: 'Passager', value: 'Toi' },
      { label: 'Vol', value: 'SG 001' },
      { label: 'Porte', value: 'Mobile' },
      { label: 'Siège', value: '1A' },
    ],
    stampLabel: 'Départ',
    stampValue: 'Bientôt',
    heading: 'Le voyage spontané débarque sur mobile.',
    body: 'Laisse ton e-mail et reçois une notification dès l’ouverture des téléchargements.',
  },
  consent: {
    label: 'Mesure d’audience',
    title: 'On mesure l’audience, mais seulement si tu veux',
    body: 'Seego utilise PostHog pour comprendre comment cette page est utilisée et l’améliorer. Rien n’est enregistré sans ton accord, et tu peux changer d’avis à tout moment.',
    refuse: 'Refuser',
    accept: 'Accepter',
  },
  footer: {
    madeWith: 'Fait avec ❤ pour les voyageurs.',
    legalNav: 'Informations légales',
    legalNotice: 'Mentions légales',
    privacy: 'Confidentialité',
    cookies: 'Gérer mes cookies',
  },
  legal: {
    back: 'Retour à l’accueil',
    lastUpdated: 'Dernière mise à jour :',
  },
};

export type Messages = typeof fr;
