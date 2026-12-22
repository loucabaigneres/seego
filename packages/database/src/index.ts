import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import * as enums from './enums.js';
import * as admin from './schemas/admin.js';
import * as auth from './schemas/auth.js';
import * as catalogue from './schemas/catalogue.js';
import * as creator from './schemas/creator.js';
import * as discovery from './schemas/discovery.js';
import * as document from './schemas/document.js';
import * as inspiration from './schemas/inspiration.js';
import * as newsletter from './schemas/newsletter.js';
import * as payment from './schemas/payment.js';
import * as privacy from './schemas/privacy.js';
import * as trip from './schemas/trip.js';
import * as onboarding from './schemas/onboarding.js';
import * as waitlist from './schemas/waitlist.js';

export * from './enums.js';
export * from './schemas/admin.js';
export * from './schemas/auth.js';
export * from './schemas/catalogue.js';
export * from './schemas/creator.js';
export * from './schemas/discovery.js';
export * from './schemas/document.js';
export * from './schemas/inspiration.js';
export * from './schemas/newsletter.js';
export * from './schemas/payment.js';
export * from './schemas/privacy.js';
export * from './schemas/trip.js';
export * from './schemas/onboarding.js';
export * from './schemas/waitlist.js';

export * from './catalogue/write.js';
export * from './catalogue/cityProfiles.js';
export { loadDiscoveryData, type DiscoveryContentData } from './data.js';
export type { DiscoveryTags } from './schemas/inspiration.js';

export const schema = {
  ...enums,
  ...admin,
  ...auth,
  ...catalogue,
  ...creator,
  ...discovery,
  ...document,
  ...inspiration,
  ...newsletter,
  ...payment,
  ...privacy,
  ...trip,
  ...onboarding,
  ...waitlist,
};

export const createClient = (connectionString: string) => {
  const client = postgres(connectionString);
  return drizzle({ client, schema });
};
