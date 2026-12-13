import type { RouterOutputs } from '@/lib/trpc';

/** A place of the swipe deck, as returned by `discovery.feed`. */
export type DiscoveryPlace = RouterOutputs['discovery']['feed'][number];
