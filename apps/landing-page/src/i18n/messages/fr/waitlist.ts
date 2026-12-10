export const waitlist = {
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
  // Consent notice under the form. Sent with each sign-up (text of `consentBefore` + `consentLink`
  // + `consentAfter`) and stored as proof: rewording it is fine, the new text is what gets stored.
  consentBefore:
    'En t’inscrivant, tu acceptes de recevoir un e-mail de Seego au lancement de l’app. Tu peux te désinscrire à tout moment. Plus d’infos dans notre ',
  consentLink: 'politique de confidentialité',
  consentAfter: '.',
};

export const boardingPass = {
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
};
