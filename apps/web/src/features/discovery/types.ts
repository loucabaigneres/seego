import type { RouterOutputs } from '@/lib/trpc';

// ─── Types derived from the tRPC router (single source of truth) ───────────────
export type DiscoveryItem = RouterOutputs['discovery']['start']['cards'][number];
export type SessionProgress = RouterOutputs['discovery']['start']['progress'];
export type DestinationResult = RouterOutputs['discovery']['result'];
export type Destination = DestinationResult['destinations'][number];
export type LikedPlace = Destination['likedHere'][number];
export type SaveDestinationOutput = RouterOutputs['discovery']['saveDestination'];

export interface SaveState {
  isPending: boolean;
  isError: boolean;
}

export interface DragState {
  x: number;
  y: number;
  active: boolean;
}

export type LeavingDirection = 'like' | 'skip';
