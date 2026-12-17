import { generateText, type LanguageModel } from 'ai';

import { getAnalysisModel } from '../aiProvider.js';
import { explainDestination, type ExplanationInput, MONTHS } from './explain.js';

/**
 * The "Pourquoi {ville}" paragraph of a proposed destination, written by the AI model of
 * `AI_MODEL` from the model's figures, so that it reads as written for this user. Falls back to
 * the text built by code (`explain.ts`) when the model fails or answers out of format.
 */

export type PlaceKind = 'activité' | 'restaurant' | 'hôtel';

export interface SummaryPlace {
  name: string;
  kind: PlaceKind;
}

export interface SummaryInput extends ExplanationInput {
  country: string;
  /** Places liked in this city (their names are also `likedNames`). */
  likedPlaces: SummaryPlace[];
  /** Places of the city that match the tastes, not swiped yet. */
  suggestedPlaces: SummaryPlace[];
}

const INSTRUCTIONS = `Tu écris pour Seego, une app qui aide à choisir sa destination de voyage : l'utilisateur swipe des lieux (activités, restaurants, hôtels) et Seego lui propose la ville qui correspond à ses coups de cœur. Tu rédiges le paragraphe « Pourquoi {ville} » de la fiche de résultat.

Règles :
- 3 ou 4 phrases, entre 60 et 80 mots, en français correct, en tutoyant l'utilisateur.
- Commence par ce qui ressort de ses coups de cœur, puis explique pourquoi la ville y répond.
- Si le mois du voyage est donné, dis le temps qu'il fera avec la température.
- Ne recopie jamais les étiquettes telles quelles (par exemple « Nature & paysages » ou « Haut de gamme ») : reformule-les avec des mots naturels (les grands espaces, les adresses chic…).
- Tu peux citer un ou deux lieux qu'il a aimés ou qui l'attendent, en abrégeant les noms trop longs et en respectant leur type (un hôtel n'est pas un restaurant).
- Pas de pourcentage, pas de guillemets, pas d'emoji, pas de tiret cadratin, pas de titre ni de liste.
- N'invente ni lieu, ni prix, ni chiffre. Tu peux évoquer l'ambiance connue de la ville, en restant général et exact.
- Ton chaleureux et sobre, sans superlatifs creux.

Réponds uniquement avec le paragraphe.`;

const REQUEST_TIMEOUT_MS = 15_000;

/** How much of the city's places have a taste, in words the model can rephrase. */
function presence(share: number): string {
  if (share >= 0.99) return 'oui, c’est son cadre';
  if (share >= 0.3) return 'très présent';
  if (share >= 0.1) return 'présent';
  return 'peu présent';
}

/** The facts the paragraph may use, one per line. */
export function summaryPrompt(input: SummaryInput): string {
  const lines = [`Ville : ${input.city} (${input.country})`];
  if (input.month !== null) {
    const temperature = input.tempHighC !== null ? `, ${input.tempHighC} °C en moyenne` : '';
    lines.push(`Mois du voyage : ${MONTHS[input.month - 1]}${temperature}`);
  }
  if (input.userTastes.length > 0) {
    lines.push('Ce que l’utilisateur aime le plus, et sa place dans la ville :');
    for (const taste of input.userTastes) {
      lines.push(`- ${taste.label} : ${presence(taste.share)}`);
    }
  }
  const userFeatures = new Set(input.userTastes.map((taste) => taste.feature));
  const extras = input.cityTastes.filter((taste) => !userFeatures.has(taste.feature));
  if (extras.length > 0) {
    lines.push(
      `Autres points forts de la ville parmi ce qu’il a aimé : ${extras.map((taste) => taste.label).join(', ')}`,
    );
  }
  const places = (list: SummaryPlace[]) =>
    list
      .slice(0, 3)
      .map((place) => `${place.name} (${place.kind})`)
      .join(' ; ');
  if (input.likedPlaces.length > 0) {
    lines.push(`Lieux qu’il a aimés dans cette ville : ${places(input.likedPlaces)}`);
  }
  if (input.suggestedPlaces.length > 0) {
    lines.push(`Lieux qui lui correspondent sur place : ${places(input.suggestedPlaces)}`);
  }
  return lines.join('\n');
}

/** The model's answer as one plain paragraph, or null when it is out of format. */
export function cleanSummary(text: string): string | null {
  const raw = text.trim();
  // On the raw answer: a title, a list or several paragraphs would be flattened below.
  if (/\n|^#|^[-*•]\s/.test(raw)) return null;
  const paragraph = raw
    .replace(/^["«“]\s*|\s*["»”]$/g, '')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  if (paragraph.length < 80 || paragraph.length > 900) return null;
  return paragraph;
}

/** The AI paragraph (`generated`), or the one built by code when the model fails. */
export async function writeDestinationSummary(
  input: SummaryInput,
  model?: LanguageModel,
): Promise<{ text: string; generated: boolean }> {
  try {
    const { text, finishReason } = await generateText({
      model: model ?? getAnalysisModel(),
      instructions: INSTRUCTIONS,
      prompt: summaryPrompt(input),
      temperature: 0.6,
      maxOutputTokens: 400,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const paragraph = finishReason === 'stop' ? cleanSummary(text) : null;
    if (paragraph) return { text: paragraph, generated: true };
    console.warn(`[summary] out-of-format answer for ${input.city} (${finishReason})`);
  } catch (error) {
    console.warn(`[summary] AI summary failed for ${input.city}:`, error);
  }
  return { text: explainDestination(input), generated: false };
}
