import * as WebBrowser from 'expo-web-browser';

import { type Bookable, bookingTarget } from '@/domain/place';
import { type BookingLinkSource, track } from '@/lib/analytics';

/** Opens a place's booking page (its partner link when there is one) and counts the click. */
export function openBookingLink(place: Bookable, source: BookingLinkSource): void {
  const target = bookingTarget(place);
  if (!target) return;
  track('booking_link_clicked', { source, partner: target.partner, host: target.host });
  void WebBrowser.openBrowserAsync(target.href);
}
