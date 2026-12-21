/* eslint-disable no-console */
/**
 * Runs the persona simulator on a real catalogue and prints, for each persona, how often the
 * favourite city is found. Read-only. When and how to run it: src/lib/recommendation/README.md.
 *
 *   DATABASE_URL=postgres://... \
 *     pnpm --filter @seego/api exec tsx src/scripts/simulate-destination.ts [runs]
 */
import { createClient } from '@seego/database';
import { readModelCatalogue } from '../lib/recommendation/catalogue.js';
import {
  cityPersona,
  evaluate,
  neutralSpread,
  playModelSession,
  type Persona,
  tastePersona,
} from '../lib/recommendation/simulator.js';

const runs = Number(process.argv[2] ?? 100);
const db = createClient(process.env.DATABASE_URL!);
const catalogue = await readModelCatalogue(db);
const byName = (name: string) => catalogue.cities.find((city) => city.name === name)!;

const personas: Persona[] = [
  cityPersona(byName('Lisbonne'), 0.7, 0.15),
  cityPersona(byName('Lisbonne'), 0.6, 0.25),
  cityPersona(byName('Lisbonne'), 0.5, 0.2),
  cityPersona(byName('Mykonos'), 0.7, 0.15),
  cityPersona(byName('Florence'), 0.6, 0.25),
  tastePersona(['decor:coast'], 0.65, 0.2),
  tastePersona(['theme:monuments-histoire', 'theme:culture-musees'], 0.75, 0.25),
  tastePersona(['ambiance:calme', 'hotel:charme'], 0.7, 0.25),
  tastePersona(['decor:coast'], 0.65, 0.2, {
    landscapes: ['coast'],
    vibes: ['relax'],
    travelWith: [],
    climates: [],
  }),
];

const pct = (x: number) => `${Math.round(x * 100)} %`.padStart(5);
console.log(
  `${catalogue.cities.length} villes, ${catalogue.placeById.size} lieux, ${runs} sessions\n`,
);
console.log('Persona'.padEnd(52), '1re / top 3 / swipes');
for (const persona of personas) {
  const model = evaluate(catalogue, persona, runs, playModelSession);
  console.log(
    persona.name.slice(0, 52).padEnd(52),
    `${pct(model.top1)} / ${pct(model.top3)} / ${model.meanSwipes.toFixed(1).padStart(4)}`,
  );
}
const neutral = neutralSpread(catalogue, runs * 2, playModelSession);
console.log(
  `\nSans préférence, ville la plus souvent 1re : ${pct(neutral.maxShare)}` +
    ` (hasard ${pct(neutral.uniformShare)})`,
);
process.exit(0);
