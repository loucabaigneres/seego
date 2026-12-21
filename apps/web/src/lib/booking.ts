import { track, type BookingLinkSource } from '@/lib/analytics';
import { hostnameOf } from '@/lib/place';

/** A place that can be booked: its own address and, when there is one, its partner link. */
export interface Bookable {
  url: string | null;
  bookingUrl?: string | null;
}

/**
 * Props of a link that opens a place's booking page. It opens the partner link (affiliation,
 * e.g. Booking via CJ) when there is one, else the place's own page, and counts the click.
 * `url` stays the place's address: it is what we show ("booking.com"), never the tracking host.
 */
export function bookingLinkProps(place: Bookable, source: BookingLinkSource) {
  const partner = !!place.bookingUrl && place.bookingUrl !== place.url;
  return {
    href: place.bookingUrl || place.url || undefined,
    target: '_blank',
    // `sponsored`: a paid link, as search engines ask; `noopener`: the page opened cannot drive ours.
    rel: partner ? 'sponsored noopener noreferrer' : 'noopener noreferrer',
    onClick: () => track('booking_link_clicked', { source, partner, host: hostnameOf(place.url) }),
  };
}
