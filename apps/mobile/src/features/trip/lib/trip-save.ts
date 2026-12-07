export type TripSaveState = 'hidden' | 'saved' | 'save' | 'sign-in';

/**
 * What the "save to my profile" card offers: nothing on a group trip hosted by someone else
 * (it is the host's), nothing to do once the trip is finalized in the user's own account, a save
 * button when signed in, a sign-in otherwise. `isOwner` comes from the API (session or guest id).
 */
export function tripSaveState(
  trip: { status: string | null; isOwner: boolean; isGroup?: boolean },
  isSignedIn: boolean,
): TripSaveState {
  if (trip.isGroup && !trip.isOwner) return 'hidden';
  if (!isSignedIn) return 'sign-in';
  return trip.status === 'finalized' && trip.isOwner ? 'saved' : 'save';
}
