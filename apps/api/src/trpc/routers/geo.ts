import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { PHOTON_LANGS, PHOTON_SCOPES, searchAddresses } from '../../lib/photon.js';
import { createTRPCRouter, creatorProcedure, rateLimited } from '../init.js';

export const geoRouter = createTRPCRouter({
  /** Address suggestions while a creator types. Creators only: it spares Photon's free server. */
  autocomplete: creatorProcedure
    .use(rateLimited('geo-autocomplete', 60))
    .input(
      z.object({
        q: z.string().trim().min(3).max(200),
        lang: z.enum(PHOTON_LANGS).default('fr'),
        scope: z.enum(PHOTON_SCOPES).default('address'),
      }),
    )
    .query(async ({ input }) => {
      try {
        return await searchAddresses(input.q, input.lang, input.scope);
      } catch (err) {
        console.error('[geo.autocomplete] Photon failed:', err);
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: 'La recherche d’adresse est indisponible. Réessaie dans un instant.',
        });
      }
    }),
});
