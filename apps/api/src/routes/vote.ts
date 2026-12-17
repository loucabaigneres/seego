import { newsletterPolls, newsletterVotes } from '@seego/database';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';

import { db } from '../lib/db.js';
import { escapeHtml } from '../lib/newsletter/blocks.js';
import { verifyVoteToken } from '../lib/unsubscribe.js';
import { brandedPage as page } from './brandedPage.js';

/**
 * Newsletter polls ("duel", "C'est toi qui décides").
 *
 * Each answer in the e-mail links to `/vote/<poll>/<answer>?t=<token>`, the token being the
 * subscriber's signed `vote_token` contact property.
 * - GET shows the question with the chosen answer and a confirmation button. Nothing is
 *   recorded on GET: mail scanners open every link of an e-mail and would vote for everyone.
 * - POST records the vote (one per address and poll; voting again changes the answer).
 */

type Params = { pollId: string; option: string };
type Query = { t?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const invalid = () => page('Lien invalide', '<p>Ce lien de vote est invalide ou incomplet.</p>');

async function loadPoll(pollId: string) {
  if (!UUID.test(pollId)) return null;
  const [poll] = await db.select().from(newsletterPolls).where(eq(newsletterPolls.id, pollId));
  return poll ?? null;
}

const closedPage = () =>
  page(
    'Vote terminé',
    '<p>Ce vote est fermé : les résultats sont dans la newsletter. Merci d’avoir participé !</p><a class="cta" href="https://www.seego.fr">Retour sur seego.fr</a>',
  );

export function registerVote(server: FastifyInstance) {
  server.get<{ Params: Params; Querystring: Query }>(
    '/vote/:pollId/:option',
    async (request, reply) => {
      reply.type('text/html; charset=utf-8').header('cache-control', 'no-store');
      const token = request.query.t ?? '';
      const poll = await loadPoll(request.params.pollId);
      const option = poll?.options.find((o) => o.key === request.params.option);
      if (!poll || !option || !verifyVoteToken(token)) return reply.status(400).send(invalid());
      if (poll.closedAt) return reply.send(closedPage());

      const action = `/vote/${poll.id}/${encodeURIComponent(option.key)}?t=${encodeURIComponent(token)}`;
      return reply.send(
        page(
          escapeHtml(poll.question),
          `<p>Ton choix : <b>${escapeHtml(option.label)}</b></p>
<form method="post" action="${action}"><button type="submit">Valider mon vote</button></form>`,
        ),
      );
    },
  );

  server.post<{ Params: Params; Querystring: Query }>(
    '/vote/:pollId/:option',
    async (request, reply) => {
      reply.type('text/html; charset=utf-8').header('cache-control', 'no-store');
      const email = verifyVoteToken(request.query.t ?? '');
      const poll = await loadPoll(request.params.pollId);
      const option = poll?.options.find((o) => o.key === request.params.option);
      if (!poll || !option || !email) return reply.status(400).send(invalid());
      if (poll.closedAt) return reply.send(closedPage());

      await db
        .insert(newsletterVotes)
        .values({ pollId: poll.id, email, optionKey: option.key })
        .onConflictDoUpdate({
          target: [newsletterVotes.pollId, newsletterVotes.email],
          set: { optionKey: option.key, votedAt: new Date() },
        });

      return reply.send(
        page(
          'A voté !',
          `<p>Ton vote pour <b>${escapeHtml(option.label)}</b> est bien enregistré. Résultats dans la prochaine newsletter.</p><a class="cta" href="https://app.seego.fr">Ouvrir Seego</a>`,
        ),
      );
    },
  );
}
