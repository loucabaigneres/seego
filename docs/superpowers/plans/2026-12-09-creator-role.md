# T-944 — Rôle créateur : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objectif :** un rôle `creator`. On l'obtient par une candidature mobile validée par un admin, ou par une attribution directe depuis le back-office. Chaque changement est tracé et notifié par e-mail.

**Architecture :**

- **Base :** deux tables, `creator_application` et `creator_profile`, et une colonne `role` dans `admin_role_events`.
- **Règles :** fonctions pures dans `apps/api/src/lib/creatorRoles.ts`.
- **API :** les routeurs tRPC `creator.*` (utilisateur connecté) et `admin.creators.*` (admin), plus `creatorProcedure` pour les tickets suivants.
- **Mobile :** la feature `features/creator` et deux routes `app/creator/*`.
- **Admin :** la feature `features/creators` et la route `_authed/creators`.

**Stack :** Drizzle, Postgres, tRPC, Fastify, Better Auth, Resend, Vitest ; Expo Router, NativeWind, Jest ; Vite, TanStack Router et Table v9, shadcn.

**Spec :** `docs/superpowers/specs/2026-12-09-creator-role-design.md`

## Contraintes globales

- **Handle :** stocké en minuscules, regex `^[a-z0-9._]{3,30}$`, unique dans `creator_profile`.
- **Liens réseaux :** `{ instagram?, tiktok?, youtube? }`, au moins un exigé dans une candidature. URLs https dont l'hôte se termine par `instagram.com`, `tiktok.com` ou `youtube.com` (ou `youtu.be`).
- **Tailles :** message de 1 à 1000 caractères, motif de refus de 1 à 500, bio de 300 au plus.
- **Rôles :** `creator` vaut créateur ; `admin` vaut admin + créateur ; `traveler` par défaut.
- **Textes :** UI en français, tutoiement. Mobile : vino pour les actions, `cta` en accent rare, ni ombre ni emoji, icônes Phosphor via `@/ui/icons`. Admin : composants shadcn de `src/components/ui`.
- **Frontières :** shared → features → app ; imports via `@/` ; pas de barrel ; les écrans restent fins.
- **Requêtes :** chacune gère le chargement, l'erreur avec réessai et l'état vide.
- **Commits :** Conventional Commits (`feat(api): …`, `feat(mobile): …`, `feat(admin): …`, `feat(database): …`), **sans ligne co-auteur**. Aucun push sans accord explicite de Raphaël.
- **API dans Docker :** redémarrer `seego_api` après chaque modification de l'API (tsx watch ne voit pas les changements sous Windows).

## Points de vigilance

1. **Handle en majuscules ou avec espaces** (« Lea.EnRoute ») : il est normalisé (`trim` + minuscules) avant validation et avant le contrôle d'unicité. → test en Tâche 2.
2. **Double envoi de candidature** (double tap, deux appareils) : l'index unique partiel déclenche une erreur 23505, renvoyée en `CONFLICT` avec « Tu as déjà une candidature en cours. », jamais en erreur 500. → test en Tâche 4.
3. **Handle pris entre la candidature et la validation** : `approve` renvoie `BAD_REQUEST` « Ce handle est déjà pris. », et l'admin peut le modifier dans le dialogue. → test en Tâche 2.
4. **Compte banni ou candidature déjà traitée au moment de la validation** : refusé, sans changement de rôle. → test en Tâche 2.
5. **Admin et créateur à la fois, à qui on retire le rôle admin** : il redevient `creator`, pas `traveler`. → test en Tâche 2 (`roleAfterAdminRevoke`).

---

### Tâche 1 : Schéma et migration

**Fichiers :**

- Modifier : `packages/database/src/enums.ts`
- Modifier : `packages/database/src/schemas/admin.ts`
- Créer : `packages/database/src/schemas/creator.ts`
- Modifier : `packages/database/src/index.ts` (import, `export *` et objet `schema`, comme pour `admin`)
- Généré : `packages/database/drizzle/0012_*.sql`

**Interfaces :**

- Produit les enums :
  - `creatorApplicationStatusEnum = pgEnum('creator_application_status', ['pending','approved','rejected'])` ;
  - `managedRoleEnum = pgEnum('managed_role', ['admin','creator'])`.
- Produit `adminRoleEvents.role` : `managedRoleEnum('role').notNull().default('admin')`.
- Produit `SocialLinks = { instagram?: string; tiktok?: string; youtube?: string }`, exporté depuis `schemas/creator.ts`.
- Produit la table `creatorProfile` :
  - `userId` text, clé primaire, FK `user.id` en cascade ;
  - `handle` varchar(30), unique, not null ;
  - `bio` varchar(300) ;
  - `avatarUrl` text ;
  - `socialLinks` jsonb `$type<SocialLinks>()`, not null, défaut `{}` ;
  - `revokedAt` timestamptz ;
  - `createdAt` et `updatedAt`, timestamptz, `defaultNow`.
- Produit la table `creatorApplication` :
  - `id` uuid, `defaultRandom` ;
  - `userId` text, not null, FK en cascade ;
  - `handle` varchar(30), not null ;
  - `socialLinks` jsonb, not null ;
  - `message` varchar(1000), not null ;
  - `status`, défaut `pending` ;
  - `rejectionReason` varchar(500) ;
  - `decidedByUserId` text, FK `set null` ;
  - `decidedAt` et `createdAt` ;
  - index `uniqueIndex('creator_application_one_pending_idx').on(t.userId).where(sql\`status = 'pending'\`)` ;
  - index sur `createdAt`.

- [ ] **Étape 1 :** écrire les enums, la colonne et `schemas/creator.ts`, et brancher les exports dans `index.ts`.
- [ ] **Étape 2 :** `pnpm --filter @seego/database db:generate`. Attendu : un fichier `drizzle/0012_*.sql` qui crée les 2 enums et les 2 tables, et un `ALTER TABLE admin_role_events ADD COLUMN role … DEFAULT 'admin' NOT NULL`. Relire le SQL : aucun `DROP`.
- [ ] **Étape 3 :** `pnpm --filter @seego/database db:migrate && pnpm --filter @seego/database build && pnpm --filter @seego/database typecheck`. Attendu : tout passe.
- [ ] **Étape 4 :** commit `feat(database): tables creator_application et creator_profile (T-944)`.

### Tâche 2 : Règles pures du rôle créateur

**Fichiers :**

- Créer : `apps/api/src/lib/creatorRoles.ts`
- Test : `apps/api/src/lib/creatorRoles.test.ts`

**Interfaces :**

- Consomme : `RoleCandidate` et `normalizeEmail` de `lib/adminRoles.ts`.
- Produit `normalizeHandle(raw: string): string` : `trim` puis minuscules, sans `@` en tête.
- Produit `HANDLE_PATTERN = /^[a-z0-9._]{3,30}$/`.
- Produit `isCreatorRole(role: string | null | undefined): boolean` : vrai pour `creator` et `admin`.
- Produit `applyRefusal(opts: { isActiveCreator: boolean; hasPending: boolean; handleTaken: boolean }): string | null`.
- Produit `creatorGrantRefusal(target: RoleCandidate | undefined, opts: { confirmEmail?: string; isActiveCreator: boolean; handleTaken: boolean }): string | null`. Elle sert à `approve` (sans `confirmEmail`) et à `grant`.
- Produit `roleAfterCreatorGrant(role: string | null): 'admin' | 'creator'` : `admin` reste `admin`.
- Produit `roleAfterCreatorRevoke(role: string | null): 'admin' | 'traveler'`.
- Produit `roleAfterAdminRevoke(hasActiveProfile: boolean): 'creator' | 'traveler'`.

Messages exacts :

| Cas                              | Message                                                             |
| -------------------------------- | ------------------------------------------------------------------- |
| compte introuvable               | `Aucun compte ne correspond.`                                       |
| e-mail de confirmation différent | `L'e-mail de confirmation ne correspond pas au compte sélectionné.` |
| déjà créateur                    | `Ce compte est déjà créateur.`                                      |
| e-mail non vérifié               | `Ce compte n'a pas encore vérifié son e-mail.`                      |
| compte banni                     | `Ce compte est banni.`                                              |
| handle pris                      | `Ce handle est déjà pris.`                                          |
| candidature en attente (`apply`) | `Tu as déjà une candidature en cours.`                              |
| déjà créateur (`apply`)          | `Tu es déjà créateur.`                                              |

- [ ] **Étape 1 : écrire les tests qui échouent.**
  - `normalizeHandle(' @Lea.EnRoute ') === 'lea.enroute'`.
  - `HANDLE_PATTERN` accepte `lea.enroute` et `a_b.9`, refuse `ab`, `a b` et une chaîne de 31 caractères.
  - `isCreatorRole` : `creator` et `admin` donnent vrai ; `traveler` et `null` donnent faux.
  - `applyRefusal` : chacun des trois drapeaux donne son message, et tous à faux donnent `null`.
  - `creatorGrantRefusal` : un cas par message du tableau (non vérifié, banni, déjà créateur, handle pris, e-mail différent, `undefined`), plus le cas valide qui donne `null`.
  - `roleAfterCreatorGrant('admin') === 'admin'` et `roleAfterCreatorGrant('traveler') === 'creator'`.
  - `roleAfterCreatorRevoke('admin') === 'admin'` et `roleAfterCreatorRevoke('creator') === 'traveler'`.
  - `roleAfterAdminRevoke(true) === 'creator'` et `roleAfterAdminRevoke(false) === 'traveler'`.
- [ ] **Étape 2 :** `pnpm --filter @seego/api exec vitest run src/lib/creatorRoles.test.ts`. Attendu : échec (module absent).
- [ ] **Étape 3 :** implémenter les fonctions ci-dessus.
- [ ] **Étape 4 :** relancer. Attendu : tout passe.
- [ ] **Étape 5 :** commit `feat(api): règles du rôle créateur (T-944)`.

### Tâche 3 : `creatorProcedure`

**Fichiers :**

- Modifier : `apps/api/src/trpc/init.ts`
- Test : `apps/api/src/trpc/creatorProcedure.test.ts`

**Interfaces :**

- Consomme : `isCreatorRole` (Tâche 2).
- Produit `export const creatorProcedure = protectedProcedure.use(isCreator)`. Elle lève FORBIDDEN avec le message `Accès réservé aux créateurs.`.

- [ ] **Étape 1 : écrire le test.** Il crée un routeur de test `createTRPCRouter({ ping: creatorProcedure.query(() => 'ok') })` et appelle `createCaller` avec un contexte `{ user, session }`, comme `callerAs` dans `routers/admin.test.ts`. Les mocks `env.js` sont copiés de ce fichier. Cas attendus :
  - anonyme : `UNAUTHORIZED` ;
  - `traveler` : `FORBIDDEN` ;
  - `creator` : `'ok'` ;
  - `admin` : `'ok'`.
- [ ] **Étape 2 :** lancer le test. Attendu : échec, `creatorProcedure` n'est pas exportée.
- [ ] **Étape 3 :** ajouter le middleware et la procédure à côté de `isAdmin`.
- [ ] **Étape 4 :** relancer. Attendu : tout passe.
- [ ] **Étape 5 :** commit `feat(api): creatorProcedure (T-944)`.

### Tâche 4 : routeur `creator.*` (candidature côté app)

**Fichiers :**

- Créer : `apps/api/src/trpc/schemas/creator.ts`
- Créer : `apps/api/src/trpc/routers/creator.ts`
- Modifier : `apps/api/src/trpc/router.ts` (`creator: creatorRouter`)
- Test : `apps/api/src/trpc/routers/creator.test.ts`

**Interfaces :**

- Consomme : la Tâche 1 (tables) et la Tâche 2 (`normalizeHandle`, `HANDLE_PATTERN`, `applyRefusal`, `isCreatorRole`).
- Produit les schémas Zod :
  - `handleSchema` : `z.string().transform(normalizeHandle).pipe(z.string().regex(HANDLE_PATTERN, 'Handle invalide : 3 à 30 caractères, lettres, chiffres, point ou tiret bas.'))` ;
  - `socialLinksSchema` : objet `{ instagram?, tiktok?, youtube? }` d'URLs vérifiées par hôte (voir Contraintes globales), vides ignorés ;
  - `applyCreatorSchema = { handle, socialLinks (refine : au moins un lien, message « Ajoute au moins un lien Instagram, TikTok ou YouTube. »), message: z.string().trim().min(1).max(1000) }`.
  - La Tâche 6 les réutilise.
- Produit `creator.apply` : `protectedProcedure.use(rateLimited('creatorApply', 3))`, entrée `applyCreatorSchema`, renvoie `{ id: string }`.
  - Il vérifie `applyRefusal` : profil actif ou `isCreatorRole`, candidature en attente, handle pris dans un profil.
  - Il renvoie `BAD_REQUEST` avec le message de refus.
  - Une erreur Postgres `23505` sur l'index de candidature en attente devient `CONFLICT` avec « Tu as déjà une candidature en cours. ».
- Produit `creator.myApplication` : `protectedProcedure.query`, renvoie

  ```ts
  {
    isCreator: boolean;
    profile: { handle; bio; avatarUrl; socialLinks } | null;
    application: { id; status; handle; rejectionReason; createdAt } | null;
  }
  ```

  - `isCreator` : `isCreatorRole(ctx.user.role)` et profil actif. Un admin sans profil n'a pas d'espace créateur.
  - `application` : la dernière candidature par `createdAt`.

- [ ] **Étape 1 : écrire les tests** (style `admin.test.ts`, faux db chaînable, `email.js` mocké).
  - `creator.apply` sans session : `UNAUTHORIZED`.
  - `applyCreatorSchema` (tests Zod directs) :
    - refuse un objet `socialLinks` vide ;
    - refuse `https://evil.com/x` en `instagram` ;
    - accepte `{ handle: ' @Lea.EnRoute', socialLinks: { tiktok: 'https://www.tiktok.com/@lea' }, message: 'Hello' }` et en sort `handle === 'lea.enroute'`.
  - Le faux db de l'insert lève `{ code: '23505' }` : `apply` rejette avec `CONFLICT`.
- [ ] **Étape 2 :** `pnpm --filter @seego/api exec vitest run src/trpc/routers/creator.test.ts`. Attendu : échec.
- [ ] **Étape 3 :** implémenter les schémas, le routeur et le branchement dans `router.ts`.
- [ ] **Étape 4 :** relancer, puis `pnpm --filter @seego/api typecheck`. Attendu : tout passe.
- [ ] **Étape 5 :** commit `feat(api): candidature créateur (T-944)`.

### Tâche 5 : e-mail `sendCreatorNotice`

**Fichiers :**

- Modifier : `apps/api/src/lib/email.ts`

**Interfaces :**

- Produit `sendCreatorNotice(opts: { to: string; kind: 'approved' | 'rejected' | 'revoked'; handle: string; reason?: string }): Promise<void>`.
  - Même structure que `sendAdminRoleNotice` : `FROM_TRANSACTIONAL`, texte et HTML via `escapeHtml`, `try/catch` qui logue `[email] … (creator-notice)`, sans jamais lever d'erreur.

Objets :

| `kind`     | Objet                                            |
| ---------- | ------------------------------------------------ |
| `approved` | `Bienvenue parmi les créateurs Seego, @{handle}` |
| `rejected` | `Ta candidature créateur Seego`                  |
| `revoked`  | `Ton accès créateur Seego`                       |

Le corps est libre, au tutoiement ; `rejected` inclut le motif. Raphaël relit les textes.

- [ ] **Étape 1 :** implémenter la fonction et l'ajouter aux `vi.mock('../../lib/email.js')` des tests qui chargent le routeur (`admin.test.ts`, `creator.test.ts`).
- [ ] **Étape 2 :** `pnpm --filter @seego/api typecheck && pnpm --filter @seego/api test`. Attendu : tout passe.
- [ ] **Étape 3 :** commit `feat(api): e-mails de décision créateur (T-944)`.

### Tâche 6 : routeur `admin.creators.*` et correctifs de `admin.admins`

**Fichiers :**

- Créer : `apps/api/src/trpc/routers/admin/creators.ts`
- Modifier : `apps/api/src/trpc/routers/admin.ts` (`creators: creatorsAdminRouter`)
- Modifier : `apps/api/src/trpc/schemas/admin.ts`
- Modifier : `apps/api/src/trpc/routers/admin/admins.ts`
- Test : `apps/api/src/trpc/routers/admin.test.ts`

**Interfaces :**

- Consomme : les Tâches 1, 2, 4 (`handleSchema`) et 5.
- Produit les schémas :
  - `approveCreatorSchema = { applicationId: z.uuid(), handle: handleSchema }` ;
  - `rejectCreatorSchema = { applicationId: z.uuid(), reason: z.string().trim().min(1).max(500) }` ;
  - `grantCreatorSchema = { userId, confirmEmail: email, handle: handleSchema }` ;
  - `revokeCreatorSchema = { userId }`.
- Produit les procédures, toutes en `adminProcedure` :
  - `list` → `{ creators: { userId, handle, name, email, since }[], events }` : profils où `revokedAt IS NULL`, et les 20 derniers événements `role = 'creator'`.
  - `applications` → la liste `pending` jointe au `user` (name, email), triée par `createdAt`. _shortcut : pas de pagination, faible volume attendu ; paginer au-delà d'une centaine._
  - `approve` : en transaction, `for('update')` sur la candidature (doit être `pending`) et sur l'utilisateur. Contrôle `creatorGrantRefusal` sans `confirmEmail`, puis :
    - upsert du profil (`revokedAt = null`, handle, socialLinks repris de la candidature) ;
    - `role = roleAfterCreatorGrant` ;
    - candidature passée à `approved`, avec `decidedBy` et `decidedAt` ;
    - événement `{ action: 'grant', role: 'creator' }` ;
    - puis `sendCreatorNotice approved`.
  - `reject` : candidature en `pending`, verrouillée, passée à `rejected` avec motif, `decidedBy` et `decidedAt`, puis `sendCreatorNotice rejected`.
  - `grant` : comme `approve`, mais avec `confirmEmail` et des `socialLinks` à `{}` si le profil n'existe pas encore. Une candidature `pending` existante passe à `approved`.
  - `revoke` : verrou sur l'utilisateur, puis profil actif obligatoire (sinon « Ce compte n'est pas créateur. »). `revokedAt = now`, `role = roleAfterCreatorRevoke`, événement `{ action: 'revoke', role: 'creator' }`, puis `sendCreatorNotice revoked`.
- Modifie `admins.ts` :
  - `list` filtre les événements sur `role = 'admin'` ;
  - `revoke` écrit `roleAfterAdminRevoke(<profil actif existe>)` au lieu de `'traveler'`.

- [ ] **Étape 1 : ajouter les tests dans `admin.test.ts`.**
  - `admin.creators.applications` : `traveler` donne `FORBIDDEN`, anonyme donne `UNAUTHORIZED`.
  - `rejectCreatorSchema` refuse un motif vide.
- [ ] **Étape 2 :** lancer les tests. Attendu : échec.
- [ ] **Étape 3 :** implémenter.
- [ ] **Étape 4 :** `pnpm turbo run lint typecheck test --filter=@seego/api`. Attendu : tout passe.
- [ ] **Étape 5 :** commit `feat(api): gestion admin des créateurs (T-944)`.

### Tâche 7 : mobile, candidature et espace créateur

**Fichiers :**

- Créer : `apps/mobile/src/features/creator/lib/creatorForm.ts` et `creatorForm.test.ts`
- Créer : `apps/mobile/src/features/creator/hooks/useCreatorStatus.ts` et `useApplyCreator.ts`
- Créer : `apps/mobile/src/features/creator/components/CreatorEntry.tsx` et `CreatorApplicationForm.tsx`
- Créer : `apps/mobile/src/app/creator/apply.tsx` et `apps/mobile/src/app/creator/index.tsx`
- Modifier : `apps/mobile/src/app/(tabs)/profile.tsx` (`<CreatorEntry />` en bas du scroll)
- Modifier : `apps/mobile/src/features/profile/hooks/useProfileRefresh.ts` (invalide aussi `creator.myApplication`)

**Interfaces :**

- Consomme : `creator.myApplication` et `creator.apply` (Tâche 4), typés via `RouterOutputs['creator']['myApplication']`.
- Produit `validateCreatorForm(values: { handle: string; instagram: string; tiktok: string; youtube: string; message: string }): { ok: true; input: RouterInputs['creator']['apply'] } | { ok: false; errors: Partial<Record<keyof values, string>> }`. Elle reprend les règles de handle, d'hôte et de taille des Contraintes globales, avec les mêmes messages que l'API.
- Produit `useCreatorStatus()` → `{ status: 'loading' | 'error' | 'none' | 'pending' | 'rejected' | 'creator'; data; retry }`.
- Produit `useApplyCreator()` → `{ submit(input), isPending, error }`. En cas de succès, il invalide `creator.myApplication` et revient en arrière.

`CreatorEntry` selon le statut :

| Statut     | Affichage                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------ |
| `none`     | lien texte discret « Tu crées du contenu voyage ? Rejoins les créateurs », vers `/creator/apply` |
| `pending`  | ligne « Candidature en cours d'examen »                                                          |
| `rejected` | motif, plus le lien « Recandidater »                                                             |
| `creator`  | carte « Espace créateur » avec `@handle`, vers `/creator`                                        |
| `error`    | `ErrorState` compact avec réessai                                                                |
| `loading`  | rien                                                                                             |

`app/creator/index.tsx` : avatar (`profile.avatarUrl ?? user.image`, sinon initiales), `@handle` et le texte « Bientôt : publier ton premier voyage. ». Si l'utilisateur n'est pas créateur, retour au Profil.

- [ ] **Étape 1 : écrire les tests Jest** de `validateCreatorForm`.
  - Handle `' @Lea.EnRoute'` avec un lien TikTok valide : `ok` et `input.handle === 'lea.enroute'`.
  - Aucun lien : erreur sur `instagram`, avec le message de l'API.
  - `instagram: 'https://evil.com'` : erreur sur `instagram`.
  - Message vide : erreur sur `message`.
- [ ] **Étape 2 :** `pnpm --filter @seego/mobile exec jest src/features/creator/lib/creatorForm.test.ts`. Attendu : échec.
- [ ] **Étape 3 :** implémenter la lib, les hooks, les composants et les routes.
- [ ] **Étape 4 :** `pnpm turbo run lint typecheck test --filter=@seego/mobile`. Attendu : tout passe.
- [ ] **Étape 5 :** commit `feat(mobile): candidature et espace créateur (T-944)`.

### Tâche 8 : admin, page Créateurs

**Fichiers :**

- Déplacer : `apps/admin/src/features/admins/hooks/useAdminCandidate.ts` vers `apps/admin/src/hooks/useAccountLookup.ts`
- Déplacer : `apps/admin/src/features/admins/lib/candidate.ts` vers `apps/admin/src/lib/candidate.ts`
- Déplacer : `apps/admin/src/features/admins/lib/providers.ts` vers `apps/admin/src/lib/providers.ts`, si `CandidateSummary` en a besoin
- Après le déplacement, mettre à jour les imports dans `features/admins/*`.
- Créer : `apps/admin/src/features/creators/hooks/useCreators.ts`
- Créer : `apps/admin/src/features/creators/components/` :
  - `CreatorsPage.tsx` ;
  - `ApplicationsCard.tsx` ;
  - `CreatorsCard.tsx` ;
  - `ApproveApplicationDialog.tsx` ;
  - `RejectApplicationDialog.tsx` ;
  - `AddCreatorDialog.tsx` ;
  - `RevokeCreatorDialog.tsx`.
- Créer : `apps/admin/src/features/creators/lib/columns.ts`
- Créer : `apps/admin/src/app/routes/_authed/creators.tsx`
- Modifier : `apps/admin/src/app/routes/_authed.tsx` (`{ to: '/creators', label: 'Créateurs' }` après Administrateurs)

**Interfaces :**

- Consomme les procédures `admin.creators.*` (Tâche 6) et `admin.admins.lookup`.
- Produit `useCreators()` → `{ creators, events, applications, approve, reject, grant, revoke }`.
  - Il suit le modèle de `features/admins/hooks/useAdmins.ts`.
  - Il invalide `admin.creators.list` et `admin.creators.applications` après chaque mutation.
- Dialogues et formulaires :
  - **Valider** : handle prérempli et modifiable ; l'erreur API s'affiche dans le champ.
  - **Refuser** : motif obligatoire.
  - **Ajouter** : recherche par e-mail, résumé du compte (`CandidateSummary` reste dans `features/admins` ; le recopier en version simplifiée est accepté), puis e-mail retapé et handle.
  - **Retirer** : simple confirmation.
- Tableaux : `DataTable` avec `createColumnHelper<DataTableFeatures, T>()`.
- Chaque carte gère le chargement (`Skeleton`), l'erreur (`ErrorState`) et le vide (`Empty`).

- [ ] **Étape 1 :** déplacer la recherche de compte, puis `pnpm turbo run lint typecheck --filter=@seego/admin`. Attendu : tout passe, et la page Administrateurs reste inchangée à l'usage.
- [ ] **Étape 2 :** implémenter la feature, la route et la navigation (`routeTree.gen.ts` est régénéré par le plugin Vite).
- [ ] **Étape 3 :** `pnpm turbo run lint typecheck build --filter=@seego/admin`. Attendu : tout passe.
- [ ] **Étape 4 :** commit `feat(admin): page Créateurs (T-944)`.

### Tâche 9 : vérification de bout en bout

- [ ] **Étape 1 :** `pnpm lint && pnpm typecheck && pnpm test`. Attendu : tout passe.
- [ ] **Étape 2 :** `docker restart seego_api`, puis lancer l'admin (:5175) et Expo.
- [ ] **Étape 3 :** scénario manuel, à faire avec Raphaël.
  1. Avec le compte voyageur vérifié :
     - Profil → « Tu crées du contenu voyage ? » → envoyer la candidature (`@Test.Handle`, un lien TikTok) ;
     - l'état « en cours » s'affiche.
  2. Dans l'admin, Créateurs : la candidature apparaît. La refuser avec un motif → e-mail reçu.
  3. Sur mobile, après tirer pour rafraîchir : motif et « Recandidater » → recandidater.
  4. Valider dans l'admin. Attendu :
     - `user.role = 'creator'` ;
     - profil créé avec `handle = 'test.handle'` ;
     - e-mail reçu ;
     - la carte « Espace créateur » s'affiche après rafraîchissement.
  5. Retirer le rôle → le compte repasse `traveler`, l'événement apparaît dans le journal.
  6. « Ajouter un créateur » sur le compte admin → le rôle reste `admin` et l'espace créateur s'affiche.
- [ ] **Étape 4 :** laisser un commentaire sur la carte Mylston T-944 avec le résumé et les décisions de la spec. Aucun push sans accord.
