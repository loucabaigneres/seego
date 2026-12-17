# Algorithme de destination

Trouve la ville qui plaît le plus à un voyageur à partir de ses swipes sur des lieux (activités,
restaurants, hôtels). Le détail du modèle est en tête de `model.ts`.

| Fichier              | Rôle                                                                                            |
| -------------------- | ----------------------------------------------------------------------------------------------- |
| `model.ts`           | Le modèle, sans base de données : filtres, goûts, estimation par ville, arrêt                   |
| `catalogue.ts`       | Lit le catalogue (lieux, profils de villes, cartes) ; `lib/catalog.ts` le garde 24 h en mémoire |
| `session.ts`         | Lien avec la base : session, swipes, exclusions de santé, textes « Pourquoi »                   |
| `summary.ts`         | Texte « Pourquoi {ville} » écrit par le modèle d'IA (`AI_MODEL`)                                |
| `explain.ts`         | Le même texte construit par le code, quand l'IA échoue                                          |
| `destinationTrip.ts` | Enregistre la destination choisie et les lieux aimés dans le voyage                             |
| `simulator.ts`       | Simulateur de personas, pour mesurer chaque évolution                                           |

Les procédures tRPC sont dans `trpc/routers/discovery.ts`, leurs schémas dans
`trpc/schemas/discovery.ts`.

## Mesurer une évolution

Le simulateur joue des sessions complètes avec des personas dont on connaît la ville préférée, et
compte combien de fois l'algorithme la trouve.

- **Tests (`simulator.test.ts`)** : sur un petit catalogue synthétique, des scores minimums. Ils
  tournent en CI et bloquent une régression nette.
- **Script (`src/scripts/simulate-destination.ts`)** : sur le vrai catalogue. À lancer avant toute
  PR qui touche aux paramètres (`PARAMS` dans `model.ts`), aux features d'un lieu
  (`catalogue.ts`) ou aux règles d'arrêt, puis à reporter dans le tableau ci-dessous.

```bash
# En lecture seule, sur une base locale qui a le catalogue (jamais la prod : c'est long et lourd)
DATABASE_URL=postgres://... pnpm --filter @seego/api exec tsx src/scripts/simulate-destination.ts 60
```

Le nombre de sessions par persona est l'argument (100 par défaut, compter plusieurs minutes). Les tirages
sont seedés : à catalogue et code égaux, les résultats sont identiques d'une exécution à l'autre.

Pour comparer avec la version précédente, lancer le même script avec le même nombre de sessions
sur l'ancien commit, dans un `git worktree` :

```bash
git worktree add ../seego-avant <commit>
cd ../seego-avant && pnpm install && pnpm --filter @seego/database build
DATABASE_URL=postgres://... pnpm --filter @seego/api exec tsx src/scripts/simulate-destination.ts 60
```

## Résultats de référence

Décembre 2026, catalogue local de 35 villes et 1 450 lieux, 60 sessions par persona.

- **1re** : part des sessions où la ville proposée en premier est une préférée du persona.
- **top 3** : part où une préférée est parmi les 3 villes proposées.
- **swipes** : nombre moyen de swipes avant le résultat (50 au plus).

Un persona « Lisbonne 70/15 » aime 70 % des lieux de Lisbonne et 15 % des autres. Un persona de
goût (« decor:coast 65/20 ») aime 65 % des lieux qui ont ce trait, 20 % des autres ; ses villes
préférées sont celles où il aime le plus de lieux.

| Persona                      | 1re  | top 3 | swipes |
| ---------------------------- | ---- | ----- | ------ |
| Lisbonne 70/15               | 40 % | 48 %  | 44,5   |
| Lisbonne 60/25               | 23 % | 42 %  | 44,3   |
| Lisbonne 50/20               | 18 % | 25 %  | 47,0   |
| Mykonos 70/15                | 48 % | 55 %  | 44,1   |
| Florence 60/25               | 20 % | 30 %  | 45,0   |
| Bord de mer 65/20            | 97 % | 100 % | 40,3   |
| Monuments et musées 75/25    | 2 %  | 10 %  | 46,2   |
| Calme et hôtels de charme    | 13 % | 28 %  | 45,0   |
| Bord de mer 65/20, avec quiz | 98 % | 100 % | 40,7   |

Sans préférence (40 % des lieux aimés partout), la ville la plus souvent proposée en premier
l'est dans 6 % des sessions, pour 3 % au hasard : aucune ville n'est nettement favorisée.

Ce qu'on en retient : un goût marqué (le bord de mer) est trouvé presque à chaque fois ; une ville
précise parmi 35 en 50 swipes l'est entre une fois sur cinq et une fois sur deux selon la netteté
du persona. Les goûts partagés par beaucoup de villes (monuments, musées) ne désignent pas une
ville en particulier.

Les chiffres cités en commentaire dans `PARAMS` viennent de ces simulations, faites au moment où
chaque paramètre a été choisi (avec les variantes écartées).
