import { eq, isNull, and } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';

import { db } from '../lib/db.js';
import { markNewsletterContactUnsubscribed } from '../lib/newsletter.js';
import { waitlistLeads } from '../lib/tables.js';
import { verifyUnsubscribeToken } from '../lib/unsubscribe.js';
import { brandedPage as page } from './brandedPage.js';

/**
 * Newsletter unsubscribe.
 *
 * - GET  /unsubscribe?token=…  shows a confirmation page. Nothing changes on GET,
 *   because mail scanners prefetch links and would unsubscribe people by mistake.
 * - POST /unsubscribe?token=…  performs the opt-out. It serves both the confirmation
 *   button and the one-click mechanism (RFC 8058, `List-Unsubscribe-Post` header)
 *   used by Gmail / Apple Mail.
 *
 * The opt-out is recorded in `waitlist_leads.unsubscribed_at` and mirrored on the
 * Resend contact so broadcasts stop targeting the address.
 */

async function unsubscribe(email: string) {
  await db
    .update(waitlistLeads)
    .set({ unsubscribedAt: new Date() })
    .where(and(eq(waitlistLeads.email, email), isNull(waitlistLeads.unsubscribedAt)));

  // Best effort: the DB is the source of truth, a Resend failure must not break the opt-out.
  await markNewsletterContactUnsubscribed(email);
}

export function registerUnsubscribe(server: FastifyInstance) {
  // Form posts / one-click bodies (`List-Unsubscribe=One-Click`) carry nothing we need;
  // the token is in the query string. Accept them instead of answering 415.
  server.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string' },
    (_req, body, done) => {
      done(null, body);
    },
  );

  server.get<{ Querystring: { token?: string } }>('/unsubscribe', async (request, reply) => {
    const token = request.query.token ?? '';
    reply.type('text/html; charset=utf-8');

    if (!verifyUnsubscribeToken(token)) {
      return reply
        .status(400)
        .send(page('Lien invalide', '<p>Ce lien de désinscription est invalide ou incomplet.</p>'));
    }

    return reply.send(
      page(
        'Se désinscrire ?',
        `<p>Tu ne recevras plus la newsletter Seego.</p>
<form method="post" action="/unsubscribe?token=${encodeURIComponent(token)}"><button type="submit">Confirmer la désinscription</button></form>`,
      ),
    );
  });

  server.post<{ Querystring: { token?: string } }>('/unsubscribe', async (request, reply) => {
    const email = verifyUnsubscribeToken(request.query.token ?? '');
    reply.type('text/html; charset=utf-8');

    if (!email) {
      return reply
        .status(400)
        .send(page('Lien invalide', '<p>Ce lien de désinscription est invalide ou incomplet.</p>'));
    }

    await unsubscribe(email);
    return reply.send(
      page(
        'Tu es désinscrit(e)',
        '<p>Tu ne recevras plus la newsletter Seego. À bientôt peut-être !</p><a class="cta" href="https://www.seego.fr">Retour sur seego.fr</a>',
      ),
    );
  });
}
