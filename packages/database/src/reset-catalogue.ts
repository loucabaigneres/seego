/* eslint-disable no-console -- script lancé à la main : le rapport s'affiche en console */
import 'dotenv/config';
import { sql } from 'drizzle-orm';
import { createClient } from './index.js';

/**
 * Nettoyage complet avant le premier import du dashboard de données (une seule fois).
 *
 * Supprime, en une seule transaction :
 * - tous les voyages (jours, activités, membres, onboarding liés, sessions de découverte) ;
 * - tous les swipes (`swipe`, `discovery_swipes`) ;
 * - tous les lieux (`places`, avec leurs détails, prix et étiquettes IA) ;
 * - les comptes passés en `--remove-user`, inscrits au journal d'effacement pour qu'une
 *   restauration de sauvegarde ne les ramène pas.
 * Garde : les autres comptes, `cities`, `city_profiles`, la waitlist et la newsletter.
 *
 * Usage :
 *   pnpm --filter @seego/database db:reset-catalogue --remove-user a@b.fr --remove-user c@d.fr --dry-run
 *   pnpm --filter @seego/database db:reset-catalogue --remove-user a@b.fr --remove-user c@d.fr --confirm
 *
 * `--dry-run` fait tout dans la transaction, affiche le rapport puis annule. Sur une base qui
 * n'est pas locale, l'écriture réelle exige `--confirm`.
 */

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const confirmed = args.includes('--confirm');
const removeEmails = args
  .flatMap((arg, i) => (args[i - 1] === '--remove-user' ? [arg.trim().toLowerCase()] : []))
  .filter(Boolean);

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL environment variable is not set.');
  process.exit(1);
}

const host = new URL(url).host;
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);

console.log(`Base visée : ${host}${isLocal ? ' (locale)' : ' (DISTANTE)'}`);
console.log(dryRun ? 'Mode : dry-run, rien ne sera écrit.' : 'Mode : écriture réelle.');
console.log(`Comptes à supprimer : ${removeEmails.length ? removeEmails.join(', ') : 'aucun'}\n`);

if (!dryRun && !isLocal && !confirmed) {
  console.error('Base distante : relance avec --confirm pour écrire (ou --dry-run pour simuler).');
  process.exit(1);
}

/** Tables dont on affiche le nombre de lignes avant et après. */
const TABLES = [
  'user',
  'account',
  'session',
  'trip',
  'trip_day',
  'activity',
  'trip_members',
  'user_onboarding',
  'generated_document',
  'payment_transaction',
  'discovery_sessions',
  'discovery_swipes',
  'swipe',
  'imported_inspiration',
  'places',
  'place_details',
  'place_prices',
  'place_ai_labels',
  'cities',
  'city_profiles',
  'waitlist_leads',
] as const;

type Executor = Pick<ReturnType<typeof createClient>, 'execute'>;

async function countRows(db: Executor) {
  const counts: Record<string, number> = {};
  for (const table of TABLES) {
    const [row] = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from ${sql.identifier(table)}`,
    );
    counts[table] = row.n;
  }
  return counts;
}

class DryRunRollback extends Error {}

const db = createClient(url);

try {
  await db.transaction(async (tx) => {
    const before = await countRows(tx);

    // Des paiements sont des pièces comptables : on refuse plutôt que de les effacer.
    if (before.payment_transaction > 0) {
      throw new Error(
        `${before.payment_transaction} paiement(s) en base : nettoyage annulé, à traiter à part.`,
      );
    }

    // Les comptes à supprimer doivent tous exister : une faute de frappe arrête tout.
    const users = removeEmails.length
      ? await tx.execute<{ id: string; email: string }>(sql`
          select id, email from "user" where lower(email) in (${sql.join(
            removeEmails.map((e) => sql`${e}`),
            sql`, `,
          )})
        `)
      : [];
    const found = new Set(users.map((u) => u.email.toLowerCase()));
    const missing = removeEmails.filter((e) => !found.has(e));
    if (missing.length > 0) {
      throw new Error(`Compte(s) introuvable(s) : ${missing.join(', ')}. Rien n'a été modifié.`);
    }
    const userIds = users.map((u) => u.id);

    // 1. Voyages : les activités et les jours d'abord (pas de cascade), puis les voyages
    //    (membres, onboarding liés et sessions de découverte partent en cascade).
    await tx.execute(sql`delete from activity`);
    await tx.execute(sql`delete from trip_day`);
    await tx.execute(sql`delete from generated_document`);
    await tx.execute(sql`delete from trip`);

    // 2. Swipes : historique du feed, ils pointent vers les lieux supprimés ensuite.
    await tx.execute(sql`delete from discovery_swipes`);
    await tx.execute(sql`delete from swipe`);

    // 3. Comptes retirés (sessions, comptes OAuth, onboarding, parrainages en cascade).
    if (userIds.length > 0) {
      const ids = sql.join(
        userIds.map((id) => sql`${id}`),
        sql`, `,
      );
      await tx.execute(sql`delete from imported_inspiration where user_id in (${ids})`);
      await tx.execute(sql`delete from "user" where id in (${ids})`);
      await tx.execute(sql`
        insert into privacy.account_erasure (user_id)
        select unnest(array[${ids}]::text[])
        on conflict do nothing
      `);
    }

    // 4. Catalogue : détails, prix et étiquettes IA partent en cascade.
    await tx.execute(sql`delete from places`);

    const after = await countRows(tx);
    console.log('Table'.padEnd(22), 'avant'.padStart(7), 'après'.padStart(7));
    for (const table of TABLES) {
      const changed = before[table] !== after[table] ? '  ←' : '';
      console.log(
        table.padEnd(22),
        String(before[table]).padStart(7),
        String(after[table]).padStart(7) + changed,
      );
    }

    if (dryRun) throw new DryRunRollback();
  });
  console.log('\nNettoyage appliqué.');
  process.exit(0);
} catch (error) {
  if (error instanceof DryRunRollback) {
    console.log('\n[dry-run] Transaction annulée : rien n’a été écrit.');
    process.exit(0);
  }
  console.error('\nÉchec, transaction annulée :', error instanceof Error ? error.message : error);
  process.exit(1);
}
