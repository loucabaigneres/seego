/** Screens of the publishing wizard, in order: `draftStep` 1 is the first one. */
export const WIZARD_STEPS = ['Médias', 'Infos', 'Itinéraire', 'Partie offerte', 'Aperçu'] as const;

/** Last screen that exists; T-949 and T-950 add the next ones. */
export const LAST_STEP = 3;

/** What leaving the wizard would lose, to confirm first; null when nothing would be. */
export function leaveWarning(isDirty: boolean, hasUploads: boolean): string | null {
  const warnings = [
    isDirty && 'Tes dernières modifications seront perdues. « Brouillon » les enregistre.',
    hasUploads && 'Des photos ou vidéos ne sont pas encore envoyées : elles pourraient manquer.',
  ].filter(Boolean);
  return warnings.join('\n') || null;
}
