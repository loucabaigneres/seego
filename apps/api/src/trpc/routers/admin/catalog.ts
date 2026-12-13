import { catalogStatus, refreshCatalog } from '../../../lib/catalog.js';
import { adminProcedure, createTRPCRouter } from '../../init.js';

/** `admin.catalog.*`: the catalog the API keeps in memory (see `lib/catalog.ts`). */
export const catalogAdminRouter = createTRPCRouter({
  /** When the catalog in memory was read and how many places it holds, null when it is empty. */
  status: adminProcedure.query(({ ctx }) => catalogStatus(ctx.db)),

  /** Reads the catalog again, once, to show places that were just imported. */
  refresh: adminProcedure.mutation(({ ctx }) => refreshCatalog(ctx.db)),
});
