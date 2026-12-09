# T-944 — Rôle créateur, candidature et gestion admin

## Pourquoi

L'onglet Créateurs permet à des influenceurs voyage **déjà établis** (Instagram, TikTok) de publier des voyages sur Seego. Ce ticket pose la base dont dépendent T-945 (modèle du voyage créateur), T-948 à T-950 (assistant de publication), T-953 (modération) et T-954 (tableau de bord) : un rôle `creator`, une façon de l'obtenir et une façon pour l'équipe de le gérer.

## Objectifs

- Un 3ᵉ rôle `creator` dans `user.role`. Un créateur reste un voyageur ; un `admin` a aussi les droits créateur.
- Deux façons de devenir créateur :
  1. une candidature dans l'app mobile, validée ou refusée par un admin ;
  2. une attribution directe par un admin depuis le back-office.
- Chaque attribution ou retrait est tracé, et le créateur est prévenu par e-mail.
- `creatorProcedure` côté API, pour les tickets suivants.

## Hors périmètre

- App web (le parcours créateur est mobile d'abord).
- Candidature depuis la landing page (plus tard, peut-être).
- Upload d'avatar : il attend le stockage R2 (T-943). On affiche `user.image` ou les initiales.
- Nombre d'abonnés, badge « vérifiée », tableau de bord (T-954), signalement (T-953).

## Ce qui serait un échec

- L'entrée « Devenir créateur » mise en avant auprès de tous les voyageurs : la cible, ce sont des influenceurs. L'entrée reste discrète.
- Un admin qui perd son statut créateur quand on lui retire le rôle admin, ou l'inverse.

## Approches envisagées

| Approche                                                                                               | Pour                                          | Contre                                               | Retenue                    |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------- | ---------------------------------------------------- | -------------------------- |
| **Entrée discrète, tri admin** : lien en bas du Profil, visible de tous, au moins un lien réseau exigé | Garde les critères d'acceptation, peu de code | Quelques candidatures hors cible à refuser           | **Oui** (choix de Raphaël) |
| Sur invitation (deep link)                                                                             | Très fermé                                    | Table d'invitations et gestion du lien, environ +1 j | Non                        |
| Pas de candidature in-app                                                                              | Ticket plus petit                             | Tout passe par un contact hors app                   | Non                        |

## Conception

### Base (`packages/database`)

- **Enums** :
  - `creator_application_status` : `pending | approved | rejected` ;
  - `managed_role` : `admin | creator`.
- **`creator_profile`** :
  - `user_id` (clé primaire, FK `user` en cascade) ;
  - `handle` varchar(30), unique, stocké en minuscules, format `^[a-z0-9._]{3,30}$` ;
  - `bio` varchar(300), nullable ;
  - `avatar_url`, nullable (null = `user.image`) ;
  - `social_links` jsonb `{ instagram?, tiktok?, youtube? }` ;
  - `revoked_at`, nullable ;
  - `created_at`, `updated_at`.
- **`creator_application`** :
  - `id` uuid, `user_id` (FK en cascade) ;
  - `handle`, `social_links` (au moins un lien), `message` varchar(1000) ;
  - `status`, `rejection_reason` ;
  - `decided_by_user_id` (FK `set null`), `decided_at`, `created_at` ;
  - index unique partiel sur `user_id` `WHERE status = 'pending'` : une seule demande en attente à la fois.
- **`admin_role_events`** : on ajoute une colonne `role managed_role NOT NULL DEFAULT 'admin'`. La table n'est pas renommée, et l'historique existant reste valide.
- **Suppression de compte** : rien à ajouter dans `deleteAccount`, la cascade suffit.

### Règles du rôle

- `role = 'creator'` : créateur.
- `role = 'admin'` : admin et créateur.
- Le profil masqué (`revoked_at` renseigné) est conservé quand on retire le rôle, et réactivé si on le redonne.
- Retirer le rôle **admin** : le compte repasse en `creator` s'il a un profil actif, sinon en `traveler`. C'est une correction de `admin.admins.revoke`, qui écrit aujourd'hui `'traveler'` en dur.
- Retirer le rôle **créateur** :
  - à un `creator` : il repasse en `traveler` et le profil est masqué ;
  - à un `admin` : seul le profil est masqué, le rôle admin reste.
- Attribuer le rôle créateur à un admin : le profil est créé, le rôle reste `admin`.
- Règles pures dans `apps/api/src/lib/creatorRoles.ts`, testées comme `adminRoles.ts` :
  - e-mail vérifié, compte non banni ;
  - pas déjà créateur actif ;
  - handle libre.

### API

- **`creatorProcedure`** dans `trpc/init.ts` : session, puis rôle `creator` ou `admin`, sinon FORBIDDEN. Aucune procédure ne l'utilise encore. Le test Vitest la monte sur un petit routeur de test.
- **`creator.*`** (`protectedProcedure`) :
  - `creator.apply` : limité par `rateLimited` ; refusé si une demande est en attente, si le compte est déjà créateur ou si le handle est pris ;
  - `creator.myApplication` : renvoie `{ isCreator, profile | null, application | null }` (la dernière candidature, motif du refus compris).
- **`admin.creators.*`** (`adminProcedure`) :
  - `list` : créateurs actifs et derniers événements `role = 'creator'` ;
  - `applications` : demandes en attente, sans pagination. _shortcut : faible volume attendu, paginer au-delà d'une centaine._
  - `approve` `{ applicationId, handle }` : handle prérempli et modifiable par l'admin en cas de collision ;
  - `reject` `{ applicationId, reason }` : motif obligatoire ;
  - `grant` `{ userId, confirmEmail, handle }` : pas de mot de passe, contrairement au rôle admin ;
  - `revoke` `{ userId }`.

  Les changements de rôle se font en transaction, avec verrouillage de la ligne comme dans `admins.ts`. On réutilise `admin.admins.lookup` pour retrouver le compte.

- **`admin.admins.list`** : ne renvoie plus que les événements `role = 'admin'`.
- **E-mail** `sendCreatorNotice({ to, kind: 'approved' | 'rejected' | 'revoked', handle, reason? })` dans `email.ts`, en texte simple comme `sendAdminRoleNotice`. Envoyé au créateur uniquement ; une attribution directe envoie aussi `approved`.

### Mobile (`apps/mobile`)

Le gating ne lit pas `session.user.role`. Il s'appuie sur `creator.myApplication` (`isCreator`), pour deux raisons :

- le client Better Auth mobile n'a pas de type pour `role` ;
- `useSession` garde l'ancien rôle en cache après une validation, alors que la requête tRPC reflète tout de suite la décision de l'admin.

Le code se range dans `features/creator/` :

- `hooks/useCreatorStatus` et `hooks/useApplyCreator` ;
- `lib/creatorForm.ts` : validation pure (handle, liens, message), testée avec Jest ;
- `components/CreatorEntry` : le bloc en bas du Profil, avec quatre états :
  - pas créateur : un lien discret « Tu crées du contenu voyage ? » ;
  - candidature en cours ;
  - candidature refusée : le motif et « Recandidater » ;
  - créateur : une carte « Espace créateur ».
- `components/CreatorApplicationForm`.

Deux routes s'ajoutent :

- `app/creator/apply.tsx` : le formulaire ;
- `app/creator/index.tsx` : un espace créateur provisoire (handle, avatar, « Bientôt : publier un voyage »), que T-954 remplacera.

Le formulaire et les états suivent la charte mobile : chargement, erreur avec réessai, vide.

### Admin (`apps/admin`)

- `features/creators/` : `CreatorsPage` avec deux cartes en DataTable.
  - **Candidatures** : date, compte, handle, liens, message, et les actions Valider (dialogue avec le handle) et Refuser (dialogue avec le motif).
  - **Créateurs** : handle, e-mail, date, action Retirer, et le bouton « Ajouter un créateur » (recherche par e-mail, puis confirmation de l'e-mail et saisie du handle).
- La recherche de compte (`useAdminCandidate`, `lib/candidate`) passe de `features/admins` vers `src/hooks` et `src/lib`. Les règles de frontières interdisent à une feature d'en importer une autre.
- Route `_authed/creators.tsx` et entrée « Créateurs » dans la navigation.

## Critères d'acceptation

- Un voyageur reçoit FORBIDDEN sur une `creatorProcedure`. Test Vitest, de même que `creator` et `admin` passent.
- Candidature, puis validation admin : le rôle devient `creator`, le profil est créé, l'e-mail est reçu, l'espace créateur apparaît dans l'app.
- Un refus affiche son motif dans l'app, et la personne peut recandidater.
- Un admin attribue et retire le rôle sans candidature, et chaque action est tracée dans `admin_role_events` avec `role = 'creator'`.
- Retirer le rôle admin à un admin-créateur le laisse créateur.

## Laissé à l'implémentation

- Le libellé exact des textes et des e-mails, en tutoiement.
- La mise en page de l'écran provisoire de l'espace créateur.
