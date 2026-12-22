import { Resend } from 'resend';
import { env } from '../env.js';
import { buildUnsubscribeUrl } from './unsubscribe.js';

export const resend = new Resend(env.RESEND_API_KEY);

const FROM_TRANSACTIONAL = 'Seego <noreply@mail.seego.fr>';
export const FROM_MARKETING = 'Seego <hello@news.seego.fr>';
/** Human-read inbox (Cloudflare Email Routing → team Gmail): replies to app emails land there. */
export const REPLY_TO = 'Seego <contact@seego.fr>';

export const TEMPLATES = {
  verifyEmailOtp: 'verify-email-otp',
  resetPassword: 'reset-password',
  waitlistConfirmation: 'waitlist-confirmation',
  creatorApproved: 'creator-approved',
  creatorRejected: 'creator-rejected',
  creatorRevoked: 'creator-revoked',
} as const;

async function sendTemplate(opts: {
  to: string;
  subject: string;
  template: string;
  variables?: Record<string, string | number>;
}) {
  try {
    const { error } = await resend.emails.send({
      from: FROM_TRANSACTIONAL,
      replyTo: REPLY_TO,
      to: opts.to,
      subject: opts.subject,
      template: { id: opts.template, variables: opts.variables },
    });
    if (error) console.error(`[email] Resend error (${opts.template}):`, error);
  } catch (err) {
    console.error(`[email] send failed (${opts.template}):`, err);
  }
}

export function sendVerificationCode(to: string, code: string) {
  return sendTemplate({
    to,
    subject: 'Ton code de confirmation Seego',
    template: TEMPLATES.verifyEmailOtp,
    variables: { OTP_CODE: code },
  });
}

export function sendResetPasswordEmail(to: string, url: string) {
  return sendTemplate({
    to,
    subject: 'Réinitialise ton mot de passe Seego',
    template: TEMPLATES.resetPassword,
    variables: { RESET_URL: url },
  });
}

export function sendWaitlistConfirmation(to: string) {
  return sendTemplate({
    to,
    subject: 'Bienvenue dans la communauté Seego !',
    template: TEMPLATES.waitlistConfirmation,
    variables: { UNSUBSCRIBE_URL: buildUnsubscribeUrl(to) },
  });
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * Forwards a contact-form message to the team inbox (REPLY_TO, contact@seego.fr). Reply-To is the
 * visitor, so answering the e-mail answers them. Unlike the other sends it throws on failure: the
 * visitor must know their message was not delivered.
 */
export async function sendContactMessage(opts: {
  subject: string;
  email: string;
  message: string;
}) {
  const lines = [`De : ${opts.email}`, opts.message];
  const { error } = await resend.emails.send({
    from: FROM_TRANSACTIONAL,
    replyTo: opts.email,
    to: REPLY_TO,
    subject: `[Contact landing] ${opts.subject}`,
    text: lines.join('\n\n'),
    html: lines.map((line) => `<p>${escapeHtml(line).replace(/\r?\n/g, '<br>')}</p>`).join(''),
  });
  if (error) throw new Error(`Resend error (contact): ${error.message}`);
}

/**
 * Security notice sent when the 'admin' role changes: to the account concerned and to every
 * admin, so a mistaken or malicious change is noticed right away. Plain message (no Resend
 * template) since it is internal.
 */
export async function sendAdminRoleNotice(opts: {
  to: string[];
  action: 'grant' | 'revoke';
  targetEmail: string;
  actorEmail: string;
}) {
  if (opts.to.length === 0) return;
  const granted = opts.action === 'grant';
  const subject = granted
    ? `[Seego Admin] ${opts.targetEmail} est maintenant administrateur`
    : `[Seego Admin] ${opts.targetEmail} n'est plus administrateur`;
  const lines = [
    granted
      ? `Le compte ${opts.targetEmail} a reçu le rôle administrateur du back-office Seego.`
      : `Le compte ${opts.targetEmail} n'a plus le rôle administrateur du back-office Seego.`,
    `Modification faite par ${opts.actorEmail} le ${new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })}.`,
    "Si ce changement n'était pas prévu, préviens l'équipe immédiatement : un administrateur peut l'annuler depuis la page Administrateurs.",
  ];
  try {
    // One message per recipient so admins never see each other's addresses.
    const { error } = await resend.batch.send(
      opts.to.map((to) => ({
        from: FROM_TRANSACTIONAL,
        to,
        subject,
        text: lines.join('\n\n'),
        html: lines.map((line) => `<p>${escapeHtml(line)}</p>`).join(''),
      })),
    );
    if (error) console.error('[email] Resend error (admin-role-notice):', error);
  } catch (err) {
    console.error('[email] send failed (admin-role-notice):', err);
  }
}

/** Tells a creator about a decision on their role (application approved/rejected, role revoked). */
export function sendCreatorNotice(opts: {
  to: string;
  kind: 'approved' | 'rejected' | 'revoked';
  handle: string;
  reason?: string;
}) {
  // Resend inserts {{{VAR}}} as raw HTML, also in the plain-text part: escape only what can open
  // a tag (variables sit in element text, never in attributes) so apostrophes stay readable.
  // shortcut: a typed < or & shows as an entity in the plain-text part, fine for rare reasons.
  const escapeText = (value: string) =>
    value.replace(/[&<>]/g, (char) => `&#${char.charCodeAt(0)};`);
  const HANDLE = escapeText(opts.handle);
  const { subject, template, variables } = {
    approved: {
      subject: `Bienvenue parmi les créateurs Seego, @${opts.handle}`,
      template: TEMPLATES.creatorApproved,
      variables: { HANDLE },
    },
    rejected: {
      subject: 'Ta candidature créateur Seego',
      template: TEMPLATES.creatorRejected,
      variables: { HANDLE, REASON: escapeText(opts.reason ?? '') },
    },
    revoked: {
      subject: 'Ton accès créateur Seego',
      template: TEMPLATES.creatorRevoked,
      variables: { HANDLE },
    },
  }[opts.kind];
  return sendTemplate({ to: opts.to, subject, template, variables });
}
