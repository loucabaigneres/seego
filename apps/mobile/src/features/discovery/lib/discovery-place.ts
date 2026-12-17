import type { RouterOutputs } from '@/lib/trpc';

/** A card of the swipe deck, as returned by `discovery.start` and `discovery.swipe`. */
export type DiscoveryPlace = RouterOutputs['discovery']['start']['cards'][number];
