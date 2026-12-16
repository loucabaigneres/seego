// Script de .github/workflows/pr-labels.yml (voir "Pull request labels" dans le README).
// Chargé par actions/github-script : `await require('./.github/scripts/pr-status.cjs')({ github, context, core })`.
'use strict';

const STATUS = {
  wip: 'statut : en cours',
  review: 'statut : à review',
  commented: 'statut : commentée',
  changes: 'statut : changements demandés',
  rereview: 'statut : à re-review',
  ready: 'statut : prête à merger',
};
const STATUS_LABELS = Object.values(STATUS);

const TYPES = {
  feat: 'type : feature',
  fix: 'type : bug',
  hotfix: 'type : bug',
  refactor: 'type : refacto',
  perf: 'type : refacto',
  docs: 'type : docs',
  chore: 'type : CI / outillage',
  ci: 'type : CI / outillage',
  build: 'type : CI / outillage',
  test: 'type : CI / outillage',
  style: 'type : CI / outillage',
};
const TYPE_LABELS = [...new Set(Object.values(TYPES))];

// Labels d'alerte : posés et retirés uniquement par ce workflow.
const ALERT = {
  conflicts: 'conflits',
  stacked: 'PR empilée',
  ci: 'CI en échec',
  collision: 'collision de migration',
};
const ALERT_LABELS = Object.values(ALERT);

// Un seul label de taille à la fois, d'après additions + suppressions (hors fichiers générés).
const SIZES = [
  { max: 100, label: 'taille : S' },
  { max: 400, label: 'taille : M' },
  { max: 1000, label: 'taille : L' },
  { max: Infinity, label: 'taille : XL' },
];
const SIZE_LABELS = SIZES.map((size) => size.label);
const GENERATED = [
  /(^|\/)pnpm-lock\.yaml$/,
  /\.gen\.tsx?$/, // routeTree.gen.ts...
  /^packages\/database\/drizzle\/meta\//, // snapshots Drizzle
];

// Labels gérés par le workflow : créés s'ils manquent, couleur et description remises à jour
// s'ils ont changé ici (les autres labels existent déjà dans le dépôt et ne sont pas touchés).
// Taille : une seule teinte (bleu canard, libre dans le dépôt), de plus en plus foncée.
const LABEL_DEFS = [
  [STATUS.commented, 'c5def5', 'Des commentaires de review, pas encore de verdict'],
  [ALERT.conflicts, 'b60205', 'Conflits avec la branche de base : à rebase / merger'],
  [ALERT.stacked, 'd4c5f9', 'La PR cible une autre branche que develop / main'],
  [ALERT.ci, 'd93f0b', 'Des checks du dernier commit sont en échec'],
  [ALERT.collision, 'e99695', 'Une autre PR ouverte ajoute une migration avec le même numéro'],
  ['taille : S', 'a2dcd6', 'Moins de 100 lignes modifiées (hors fichiers générés)'],
  ['taille : M', '4db6ac', 'De 100 à 399 lignes modifiées (hors fichiers générés)'],
  ['taille : L', '00897b', 'De 400 à 999 lignes modifiées (hors fichiers générés)'],
  ['taille : XL', '004d40', '1000 lignes modifiées ou plus (hors fichiers générés) : à découper ?'],
];

const MIGRATION = /^packages\/database\/drizzle\/.*\.sql$/;
const ADDED_MIGRATION = /^packages\/database\/drizzle\/(\d+)_[^/]+\.sql$/;
const MIGRATION_LABEL = 'migration BDD';
const DESTRUCTIVE = 'migration destructive';
// DROP TABLE / COLUMN / VIEW..., ALTER ... DROP, TRUNCATE, DELETE FROM: data can be lost.
const DESTRUCTIVE_SQL = /\b(DROP|TRUNCATE)\b|\bDELETE\s+FROM\b/i;

const PATHS = [
  [/^apps\/api\//, 'app : api'],
  [/^apps\/web\//, 'app : web'],
  [/^apps\/mobile\//, 'app : mobile'],
  [/^apps\/admin\//, 'app : admin'],
  [/^apps\/landing-page\//, 'app : landing'],
  [/^packages\/database\//, 'pkg : database'],
  [/^packages\/ui\//, 'pkg : ui'],
  [MIGRATION, MIGRATION_LABEL],
  [/^apps\/api\/src\/env\.ts$/, "variables d'env"],
  [/(^|\/)\.env\.example$/, "variables d'env"],
];

const BASE_BRANCHES = ['develop', 'main'];
const MARKER = '<!-- seego-pr-status -->';
// Nom du job de pr-labels.yml : exclu du résultat de la CI (il tourne pendant qu'on le lit).
const OWN_CHECK = 'Labels';
// Titre d'équipe : `Feat/978 - explication`.
const TEAM_TITLE = /^[A-Z][a-z]+\/\d+ - .+/;

/** True when a line added by the patch can delete data. Without a patch (diff too big), assume it can. */
function destroysData(patch) {
  if (patch === undefined) return true;
  return patch
    .split('\n')
    .some((line) => line.startsWith('+') && !line.startsWith('+++') && DESTRUCTIVE_SQL.test(line));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Numéro de ticket Myleston : branche `feat/123`, titre `Feat/123 - ...` ou `feat(123): ...`. */
function ticketNumber(pr) {
  const match =
    pr.head.ref.match(/^[a-z]+\/(\d+)/i) ??
    pr.title.match(/^\s*[a-z]+\/(\d+)\b/i) ??
    pr.title.match(/^\s*[a-z]+\((\d+)\)!?:/i);
  return match?.[1];
}

/** Dernier verdict de chaque relecteur (hors auteur et bots) + date de son dernier commentaire. */
function summarizeReviews(reviews, author) {
  const byUser = new Map();
  for (const review of reviews) {
    const login = review.user?.login;
    if (!login || login === author || review.user.type === 'Bot') continue;
    if (!['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED', 'DISMISSED'].includes(review.state))
      continue;
    const entry = byUser.get(login) ?? { verdict: null, commentedAt: 0 };
    if (review.state === 'COMMENTED') {
      entry.commentedAt = Math.max(entry.commentedAt, Date.parse(review.submitted_at));
    } else {
      entry.verdict = review.state === 'DISMISSED' ? null : review;
    }
    byUser.set(login, entry);
  }
  return byUser;
}

module.exports = async function run({ github, context, core }) {
  const { owner, repo } = context.repo;
  const event = context.eventName;
  const action = context.payload.action;

  const filesCache = new Map();
  let openPrsCache;
  let labelsEnsured = false;

  async function ensureLabels() {
    if (labelsEnsured) return;
    labelsEnsured = true;
    const existing = new Map(
      (
        await github.paginate(github.rest.issues.listLabelsForRepo, { owner, repo, per_page: 100 })
      ).map((label) => [label.name, label]),
    );
    for (const [name, color, description] of LABEL_DEFS) {
      const label = existing.get(name);
      if (label) {
        if (label.color.toLowerCase() !== color || (label.description ?? '') !== description) {
          await github.rest.issues.updateLabel({ owner, repo, name, color, description });
        }
        continue;
      }
      try {
        await github.rest.issues.createLabel({ owner, repo, name, color, description });
      } catch (error) {
        if (error.status !== 422) throw error; // 422: existe déjà
      }
    }
  }

  async function openPrs() {
    openPrsCache ??= await github.paginate(github.rest.pulls.list, {
      owner,
      repo,
      state: 'open',
      per_page: 100,
    });
    return openPrsCache;
  }

  async function filesOf(number) {
    if (!filesCache.has(number)) {
      filesCache.set(
        number,
        await github.paginate(github.rest.pulls.listFiles, {
          owner,
          repo,
          pull_number: number,
          per_page: 100,
        }),
      );
    }
    return filesCache.get(number);
  }

  /** Numéros (`0013`) des migrations ajoutées par une PR. */
  async function migrationPrefixes(number) {
    const files = await filesOf(number);
    return [
      ...new Set(
        files
          .filter((file) => file.status === 'added')
          .map((file) => file.filename.match(ADDED_MIGRATION)?.[1])
          .filter(Boolean),
      ),
    ];
  }

  /** PR fraîche ; GitHub calcule `mergeable` à la demande : un `null` est relu une fois. */
  async function fetchPr(number) {
    let { data } = await github.rest.pulls.get({ owner, repo, pull_number: number });
    if (data.state === 'open' && data.mergeable === null) {
      await sleep(5000);
      ({ data } = await github.rest.pulls.get({ owner, repo, pull_number: number }));
    }
    return data;
  }

  /** Label helpers bound to one PR; `current` mirrors its labels as they change. */
  function forPr(pr) {
    const issue_number = pr.number;
    const current = new Set(pr.labels.map((label) => label.name));

    async function add(labels) {
      const missing = labels.filter((label) => !current.has(label));
      if (missing.length === 0) return;
      await github.rest.issues.addLabels({ owner, repo, issue_number, labels: missing });
      missing.forEach((label) => current.add(label));
    }

    async function remove(labels) {
      for (const name of labels.filter((label) => current.has(label))) {
        try {
          await github.rest.issues.removeLabel({ owner, repo, issue_number, name });
        } catch (error) {
          if (error.status !== 404) throw error;
        }
        current.delete(name);
      }
    }

    async function toggle(label, on) {
      if (on) await add([label]);
      else await remove([label]);
    }

    /** One status at a time: the new one replaces the others. */
    async function setStatus(label) {
      await remove(STATUS_LABELS.filter((other) => other !== label));
      await add([label]);
    }

    const currentStatus = () => STATUS_LABELS.find((label) => current.has(label));

    /** `feat(api): ...` in the title, else `Feat/123 - ...`, else `feat/123` as the branch name. */
    async function labelType() {
      const fromTitle =
        pr.title.match(/^\s*([a-z]+)(\([^)]*\))?!?:/i) ?? pr.title.match(/^\s*([a-z]+)\/\d+\b/i);
      const fromBranch = pr.head.ref.match(/^([a-z]+)\//i);
      const type = TYPES[(fromTitle?.[1] ?? fromBranch?.[1] ?? '').toLowerCase()];
      if (!type) return;
      await remove(TYPE_LABELS.filter((other) => other !== type));
      await add([type]);
    }

    /** Adds the labels of the touched apps and packages; never removes one. */
    async function labelPaths() {
      const labels = new Set();
      for (const { filename, patch } of await filesOf(issue_number)) {
        for (const [pattern, label] of PATHS) {
          if (pattern.test(filename)) labels.add(label);
        }
        if (MIGRATION.test(filename) && destroysData(patch)) labels.add(DESTRUCTIVE);
      }
      await add([...labels]);
    }

    /** Un seul label de taille, hors lockfile et fichiers générés. */
    async function labelSize() {
      const files = await filesOf(issue_number);
      const lines = files
        .filter(({ filename }) => !GENERATED.some((pattern) => pattern.test(filename)))
        .reduce((sum, file) => sum + file.additions + file.deletions, 0);
      const size = SIZES.find((candidate) => lines < candidate.max).label;
      await remove(SIZE_LABELS.filter((other) => other !== size));
      await add([size]);
      return { lines, size };
    }

    return {
      current,
      add,
      remove,
      toggle,
      setStatus,
      currentStatus,
      labelType,
      labelPaths,
      labelSize,
    };
  }

  async function lastCommitTime(number) {
    const commits = await github.paginate(github.rest.pulls.listCommits, {
      owner,
      repo,
      pull_number: number,
      per_page: 100,
    });
    return Math.max(0, ...commits.map((c) => Date.parse(c.commit.committer?.date ?? 0)));
  }

  const listReviews = (number) =>
    github.paginate(github.rest.pulls.listReviews, {
      owner,
      repo,
      pull_number: number,
      per_page: 100,
    });

  /**
   * Status of a PR from its current state, for PRs opened before this workflow: each
   * reviewer's latest verdict counts, commits pushed after a "request changes" (or after
   * comments without a verdict) mean the PR waits for a new review.
   */
  async function statusFromState(pr) {
    if (pr.draft) return STATUS.wip;
    const summary = [...summarizeReviews(await listReviews(pr.number), pr.user.login).values()];
    const verdicts = summary.map((entry) => entry.verdict).filter(Boolean);
    const changes = verdicts.filter((review) => review.state === 'CHANGES_REQUESTED');
    if (changes.length > 0) {
      const lastRequest = Math.max(...changes.map((r) => Date.parse(r.submitted_at)));
      return (await lastCommitTime(pr.number)) > lastRequest ? STATUS.rereview : STATUS.changes;
    }
    if (verdicts.some((review) => review.state === 'APPROVED')) return STATUS.ready;
    const lastComment = Math.max(0, ...summary.map((entry) => entry.commentedAt));
    if (lastComment > 0) {
      return (await lastCommitTime(pr.number)) > lastComment ? STATUS.rereview : STATUS.commented;
    }
    return STATUS.review;
  }

  /** Résultat des checks du dernier commit, sans le job de ce workflow. */
  async function ciState(sha) {
    const runs = (
      await github.paginate(github.rest.checks.listForRef, { owner, repo, ref: sha, per_page: 100 })
    ).filter((run) => run.name !== OWN_CHECK && run.conclusion !== 'skipped');
    const failed = runs
      .filter((run) => ['failure', 'timed_out', 'action_required'].includes(run.conclusion))
      .map((run) => run.name);
    const pending = runs.some((run) => run.status !== 'completed');
    const state = failed.length > 0 ? 'failed' : pending ? 'pending' : runs.length ? 'ok' : 'none';
    return { state, failed, total: runs.length };
  }

  /** Discussions de review non résolues (null si l'API GraphQL échoue). */
  async function unresolvedThreads(number) {
    try {
      let count = 0;
      let cursor = null;
      for (;;) {
        const data = await github.graphql(
          `query ($owner: String!, $repo: String!, $number: Int!, $cursor: String) {
            repository(owner: $owner, name: $repo) {
              pullRequest(number: $number) {
                reviewThreads(first: 100, after: $cursor) {
                  nodes { isResolved }
                  pageInfo { hasNextPage endCursor }
                }
              }
            }
          }`,
          { owner, repo, number, cursor },
        );
        const threads = data.repository.pullRequest.reviewThreads;
        count += threads.nodes.filter((thread) => !thread.isResolved).length;
        if (!threads.pageInfo.hasNextPage) return count;
        cursor = threads.pageInfo.endCursor;
      }
    } catch (error) {
      core.warning(`#${number}: discussions illisibles (${error.message})`);
      return null;
    }
  }

  /** PR ouvertes qui ajoutent une migration avec le même numéro : numéro -> autres PR. */
  async function findCollisions(pr, prefixes) {
    const collisions = new Map();
    if (prefixes.length === 0) return collisions;
    const others = (await openPrs()).filter(
      (other) =>
        other.number !== pr.number && other.labels.some((label) => label.name === MIGRATION_LABEL),
    );
    for (const other of others) {
      const shared = (await migrationPrefixes(other.number)).filter((p) => prefixes.includes(p));
      for (const prefix of shared) {
        collisions.set(prefix, [...(collisions.get(prefix) ?? []), other.number]);
      }
    }
    return collisions;
  }

  // ---- Titre d'équipe, avec le titre de la carte Myleston ----

  /**
   * Carte Myleston `T-123`, cherchée avec `GET /kanban/cards/search?q=T-123&status=all` (clé avec le
   * scope `kanban`, envoyée en `X-API-Key`). Active seulement si `MYLESTON_API_URL` (avec `{key}`)
   * et `MYLESTON_API_TOKEN` sont configurés. Une seule requête par carte et par exécution. Tout
   * échec renvoie `undefined` : titre tiré du premier commit, clé affichée sans lien.
   */
  const cards = new Map();
  function fetchCard(number) {
    if (!cards.has(number)) cards.set(number, loadCard(number));
    return cards.get(number);
  }

  async function loadCard(number) {
    const { MYLESTON_API_URL, MYLESTON_API_TOKEN } = process.env;
    if (!MYLESTON_API_URL || !MYLESTON_API_TOKEN) return undefined;
    const key = `T-${number}`;
    try {
      const url = MYLESTON_API_URL.replaceAll('{key}', encodeURIComponent(key)).replaceAll(
        '{number}',
        number,
      );
      const response = await fetch(url, {
        headers: { 'X-API-Key': MYLESTON_API_TOKEN, Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
      const body = await response.json().catch(() => undefined);
      if (!response.ok) throw new Error(`HTTP ${response.status} ${body?.message ?? ''}`.trim());
      // La recherche est plein texte : `T-12` peut aussi trouver `T-123`, on garde la clé exacte.
      const card = Array.isArray(body) ? body.find((item) => item?.key === key) : undefined;
      if (!card) throw new Error('carte introuvable');
      return card;
    } catch (error) {
      core.warning(`Myleston ${key}: ${error.message}`);
      return undefined;
    }
  }

  /** Lien vers la carte dans l'app : `https://myleston.com/tasks?board=<tableau>&card=<carte>`. */
  function cardUrl(card) {
    const board = card?.board?.id ?? card?.column?.board?.id;
    if (!board || card?.id === undefined) return undefined;
    return `https://myleston.com/tasks?board=${board}&card=${card.id}`;
  }

  async function cardTitle(number) {
    const title = (await fetchCard(number))?.title;
    return typeof title === 'string' && title.trim() ? title.trim() : undefined;
  }

  const stripPrefix = (subject) => subject.replace(/^[a-z]+(\([^)]*\))?!?:\s*/i, '').trim();

  /** `feat/978` + carte (ou premier commit) -> `Feat/978 - explication`. Renvoie le nouveau titre. */
  async function renameToTeamTitle(pr) {
    if (TEAM_TITLE.test(pr.title)) return undefined;
    const match = pr.head.ref.match(/^([a-z]+)\/(\d+)/i);
    if (!match) return undefined;
    const [, type, number] = match;
    let explanation = await cardTitle(number);
    if (!explanation) {
      const [first] = (
        await github.rest.pulls.listCommits({ owner, repo, pull_number: pr.number, per_page: 1 })
      ).data;
      explanation = stripPrefix(first?.commit.message.split('\n')[0] ?? '');
    }
    if (!explanation) explanation = stripPrefix(pr.title);
    // Titre vide ou simple nom de branche (`Feat/978`) : rien d'utile à écrire.
    if (!explanation || explanation.toLowerCase() === pr.head.ref.toLowerCase()) return undefined;
    const title = `${type[0].toUpperCase()}${type.slice(1).toLowerCase()}/${number} - ${explanation}`;
    await github.rest.pulls.update({ owner, repo, pull_number: pr.number, title });
    return title;
  }

  // ---- Commentaire épinglé ----

  const VERDICTS = {
    APPROVED: 'approuvée',
    CHANGES_REQUESTED: 'changements demandés',
  };

  function renderComment({
    pr,
    labels,
    reviews,
    threads,
    ci,
    size,
    stack,
    prefixes,
    collisions,
    card,
  }) {
    const status = labels.currentStatus()?.replace(/^statut : /, '');
    const rows = [['Statut', status ?? 'non défini']];

    const reviewers = [...reviews.entries()].map(
      ([login, entry]) =>
        `${login} : ${entry.verdict ? VERDICTS[entry.verdict.state] : 'commentaire'}`,
    );
    rows.push(['Reviews', reviewers.length ? reviewers.join('<br>') : 'aucune pour le moment']);
    rows.push([
      'Discussions non résolues',
      threads === null ? 'indisponible' : threads === 0 ? 'aucune' : String(threads),
    ]);

    const ciText = {
      ok: `réussie (${ci.total} checks)`,
      failed: `en échec : ${ci.failed.join(', ')}`,
      pending: 'en cours',
      none: 'aucun check sur le dernier commit',
    }[ci.state];
    rows.push(['CI du dernier commit', ciText]);

    const mergeText =
      pr.mergeable === false || pr.mergeable_state === 'dirty'
        ? `conflits avec \`${pr.base.ref}\` : à rebase ou merger`
        : pr.mergeable === true
          ? `aucun conflit avec \`${pr.base.ref}\``
          : 'calcul en cours par GitHub';
    rows.push(['Mergeabilité', mergeText]);

    const stacked = !BASE_BRANCHES.includes(pr.base.ref);
    rows.push([
      'Branche de base',
      stacked
        ? `\`${pr.base.ref}\`, PR empilée${stack ? ` sur #${stack}` : ''} : à merger après`
        : `\`${pr.base.ref}\``,
    ]);
    rows.push([
      'Taille',
      `${size.size.replace('taille : ', '')} (${size.lines} lignes hors fichiers générés)`,
    ]);

    if (prefixes.length > 0) {
      const files = prefixes.map((prefix) => `\`${prefix}\``).join(', ');
      rows.push(['Migrations ajoutées', files]);
    }
    for (const [prefix, numbers] of collisions) {
      rows.push([
        'Collision de migration',
        `\`${prefix}\` aussi ajoutée par ${numbers.map((n) => `#${n}`).join(', ')} : renuméroter avant de merger`,
      ]);
    }

    const ticket = ticketNumber(pr);
    if (ticket) {
      const key = `T-${ticket}`;
      const url = cardUrl(card);
      const column = card?.done ? 'terminée' : card?.column;
      rows.push([
        'Carte Myleston',
        `${url ? `[${key}](${url})` : key}${column ? ` · ${column}` : ''}`,
      ]);
    }

    return [
      MARKER,
      '### État de la PR',
      '',
      '| | |',
      '| --- | --- |',
      ...rows.map(([name, value]) => `| ${name} | ${value} |`),
      '',
      '<sub>Commentaire mis à jour automatiquement par le workflow `PR labels`.</sub>',
    ].join('\n');
  }

  /** Un seul commentaire du bot par PR : repéré par son marqueur, mis à jour sur place. */
  async function upsertComment(number, body) {
    const comments = await github.paginate(github.rest.issues.listComments, {
      owner,
      repo,
      issue_number: number,
      per_page: 100,
    });
    const [mine, ...duplicates] = comments.filter(
      (comment) => comment.user?.type === 'Bot' && comment.body?.includes(MARKER),
    );
    for (const duplicate of duplicates) {
      await github.rest.issues.deleteComment({ owner, repo, comment_id: duplicate.id });
    }
    if (!mine) {
      await github.rest.issues.createComment({ owner, repo, issue_number: number, body });
    } else if (mine.body !== body) {
      await github.rest.issues.updateComment({ owner, repo, comment_id: mine.id, body });
    }
  }

  // ---- Traitement d'une PR ----

  async function processPr(number, cascade = true) {
    const pr = await fetchPr(number);
    const labels = forPr(pr);
    const trigger = cascade ? event : 'cascade';

    // Merged or abandoned: nothing left to wait for.
    if (trigger === 'pull_request' && action === 'closed') {
      const hadCollision = labels.current.has(ALERT.collision);
      await labels.remove([...STATUS_LABELS, ...ALERT_LABELS, 'bloquée', 'urgent']);
      if (hadCollision || labels.current.has(MIGRATION_LABEL)) await refreshPeers(pr, true);
      return;
    }
    if (pr.state !== 'open') return;

    // Statut
    if (trigger === 'workflow_dispatch') {
      await labels.setStatus(await statusFromState(pr));
    } else if (trigger === 'pull_request') {
      switch (action) {
        case 'opened':
        case 'reopened':
          await labels.setStatus(pr.draft ? STATUS.wip : STATUS.review);
          break;
        case 'ready_for_review':
          await labels.setStatus(STATUS.review);
          break;
        case 'converted_to_draft':
          await labels.setStatus(STATUS.wip);
          break;
        case 'synchronize':
          // New commits after "request changes" or comments: back to the reviewer.
          if ([STATUS.changes, STATUS.commented].some((label) => labels.current.has(label))) {
            await labels.setStatus(STATUS.rereview);
          }
          break;
      }
    } else if (trigger === 'pull_request_review') {
      const review = context.payload.review;
      const state = review.state.toLowerCase();
      if (action === 'dismissed') {
        await labels.setStatus(await statusFromState(pr));
      } else if (state === 'changes_requested') {
        await labels.setStatus(STATUS.changes);
      } else if (state === 'approved' && !pr.draft) {
        await labels.setStatus(STATUS.ready);
      } else if (
        state === 'commented' &&
        !pr.draft &&
        review.user.login !== pr.user.login &&
        review.user.type !== 'Bot'
      ) {
        // A comment never replaces a verdict nor a pending re-review.
        const keep = [STATUS.changes, STATUS.ready, STATUS.rereview, STATUS.wip];
        if (!keep.some((label) => labels.current.has(label)))
          await labels.setStatus(STATUS.commented);
      }
    }

    // Assigne l'auteur à l'ouverture (pas de reviewer : l'équipe se répartit les reviews).
    if (trigger === 'pull_request' && action === 'opened') {
      if (pr.assignees.length === 0 && pr.user.type !== 'Bot') {
        try {
          await github.rest.issues.addAssignees({
            owner,
            repo,
            issue_number: number,
            assignees: [pr.user.login],
          });
        } catch (error) {
          core.warning(`#${number}: assignation impossible (${error.message})`);
        }
      }
      try {
        const title = await renameToTeamTitle(pr);
        if (title) pr.title = title; // GITHUB_TOKEN ne redéclenche pas `edited` : on relit à la main.
      } catch (error) {
        core.warning(`#${number}: renommage impossible (${error.message})`);
      }
    }

    // Type et fichiers touchés
    const titleEdited =
      trigger === 'pull_request' && action === 'edited' && context.payload.changes?.title;
    if (
      ['workflow_dispatch', 'cascade'].includes(trigger) ||
      (trigger === 'pull_request' && ['opened', 'reopened'].includes(action)) ||
      titleEdited
    ) {
      await labels.labelType();
    }
    await labels.labelPaths();

    // Alertes
    const size = await labels.labelSize();
    const stacked = !BASE_BRANCHES.includes(pr.base.ref);
    await labels.toggle(ALERT.stacked, stacked);
    if (pr.mergeable === false || pr.mergeable_state === 'dirty')
      await labels.add([ALERT.conflicts]);
    else if (pr.mergeable === true) await labels.remove([ALERT.conflicts]);
    // mergeable toujours null : on ne touche à rien.
    const ci = await ciState(pr.head.sha);
    await labels.toggle(ALERT.ci, ci.state === 'failed');

    const prefixes = await migrationPrefixes(number);
    const collisions = await findCollisions(pr, prefixes);
    const hadCollision = labels.current.has(ALERT.collision);
    await labels.toggle(ALERT.collision, collisions.size > 0);

    // Commentaire épinglé
    const ticket = ticketNumber(pr);
    const [reviews, threads, stack, card] = await Promise.all([
      listReviews(number).then((list) => summarizeReviews(list, pr.user.login)),
      unresolvedThreads(number),
      stacked
        ? github.rest.pulls
            .list({ owner, repo, state: 'open', head: `${owner}:${pr.base.ref}`, per_page: 1 })
            .then((res) => res.data[0]?.number)
        : undefined,
      ticket ? fetchCard(ticket) : undefined,
    ]);
    await upsertComment(
      number,
      renderComment({ pr, labels, reviews, threads, ci, size, stack, prefixes, collisions, card }),
    );

    core.info(`#${number} ${pr.title}: ${[...labels.current].join(', ')}`);

    // Les PR en collision (ou qui ne le sont plus) mettent à jour leur label et leur commentaire.
    if (cascade) {
      const peers = new Set([...collisions.values()].flat());
      await refreshPeers(pr, hadCollision !== collisions.size > 0, peers);
    }
  }

  /** Relance (sans cascade) les PR ouvertes touchées par un changement de collision. */
  async function refreshPeers(pr, changed, peers = new Set()) {
    const targets = (await openPrs()).filter((other) => {
      if (other.number === pr.number) return false;
      const labeled = other.labels.some((label) => label.name === ALERT.collision);
      return changed ? labeled || peers.has(other.number) : peers.has(other.number) && !labeled;
    });
    for (const other of targets) {
      try {
        await processPr(other.number, false);
      } catch (error) {
        core.warning(`#${other.number}: ${error.message}`);
      }
    }
  }

  // ---- Routage ----

  await ensureLabels();

  if (event === 'workflow_dispatch') {
    for (const pr of await openPrs()) await processPr(pr.number);
  } else if (event === 'workflow_run') {
    // CI terminée : met à jour les PR de la branche (les PR de fork sont exclues par le workflow).
    const run = context.payload.workflow_run;
    const { data } = await github.rest.pulls.list({
      owner,
      repo,
      state: 'open',
      head: `${owner}:${run.head_branch}`,
    });
    for (const pr of data) await processPr(pr.number);
  } else {
    await processPr(context.payload.pull_request.number);
  }
};
