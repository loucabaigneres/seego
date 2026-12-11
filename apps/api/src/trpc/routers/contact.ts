import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { sendContactMessage } from '../../lib/email.js';
import { createTRPCRouter, publicProcedure, rateLimited } from '../init.js';

const sendInput = z.object({
  // No line breaks: it becomes the e-mail's subject header.
  subject: z
    .string()
    .trim()
    .min(1)
    .max(150)
    .regex(/^[^\r\n]*$/),
  email: z.email('Adresse e-mail invalide.').max(254),
  message: z.string().trim().min(10).max(5000),
  // Honeypot: hidden from people, filled in by bots.
  website: z.string().max(200).optional(),
});

export const contactRouter = createTRPCRouter({
  /** Landing page contact form: e-mails the message to the team inbox. Public, nothing stored. */
  send: publicProcedure
    .use(rateLimited('contact', 3))
    .input(sendInput)
    .mutation(async ({ input }) => {
      // Pretend it worked so the bot learns nothing.
      if (input.website) return { success: true };

      try {
        await sendContactMessage({
          subject: input.subject,
          email: input.email.trim().toLowerCase(),
          message: input.message,
        });
      } catch (err) {
        console.error('[contact] send failed:', err);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: "Le message n'a pas pu être envoyé.",
        });
      }

      return { success: true };
    }),
});
