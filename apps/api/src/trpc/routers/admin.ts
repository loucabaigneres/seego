import { createTRPCRouter } from '../init.js';
import { adminsRouter } from './admin/admins.js';
import { creatorsAdminRouter } from './admin/creators.js';
import { catalogAdminRouter } from './admin/catalog.js';
import { emailAdminRouter } from './admin/email.js';
import { newsletterAdminRouter } from './admin/newsletter.js';
import { waitlistAdminRouter } from './admin/waitlist.js';

/** Back-office procedures (`admin.*`), one sub-router per section in `./admin/`. */
export const adminRouter = createTRPCRouter({
  admins: adminsRouter,
  creators: creatorsAdminRouter,
  catalog: catalogAdminRouter,
  email: emailAdminRouter,
  newsletter: newsletterAdminRouter,
  waitlist: waitlistAdminRouter,
});
