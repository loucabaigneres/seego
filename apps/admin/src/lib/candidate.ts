import type { RouterOutputs } from '@/lib/trpc';

/** An account found by e-mail before a role change (`admin.admins.lookup`). */
export type Candidate = NonNullable<RouterOutputs['admin']['admins']['lookup']>;
