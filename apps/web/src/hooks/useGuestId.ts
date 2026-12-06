import { useState } from 'react';
import { getOrCreateGuestId } from '@/lib/guest-id';

export function useGuestId() {
  // Pass function to useState to avoid generating a new UUID on every render
  const [guestId] = useState<string>(getOrCreateGuestId);

  return guestId;
}
