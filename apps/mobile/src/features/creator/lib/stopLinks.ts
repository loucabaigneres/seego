import type { RouterInputs } from '@/lib/trpc';

export type StopLink = RouterInputs['creatorTrip']['itinerary']['saveStop']['links'][number];
export type StopLinkType = StopLink['type'];

// Same bound as the API.
export const MAX_LINKS_PER_STOP = 5;

export const LINK_LABELS: Record<StopLinkType, string> = {
  google_maps: 'Google Maps',
  booking: 'Booking',
  reservation: 'Réservation',
  website: 'Site web',
};

/** Sites to book a table, a room or an activity, whatever their country domain. */
const RESERVATION_SITES = [
  'thefork',
  'lafourchette',
  'opentable',
  'resy',
  'sevenrooms',
  'getyourguide',
  'viator',
  'tiqets',
  'airbnb',
  'hotels',
  'expedia',
  'agoda',
];

/** Affiliate networks: their links only redirect to the partner. */
const AFFILIATE_DOMAINS = [
  'awin1.com',
  'tidd.ly',
  'anrdoezrs.net',
  'dpbolvw.net',
  'jdoqocy.com',
  'kqzyfj.com',
  'tkqlhce.com',
  'tp.st',
  'stay22.com',
];
const AFFILIATE_PARAMS =
  /[?&](aid|aff|affid|aff_id|affiliate|affiliate_id|ref|partner|partner_id|tag|pid|cjevent|awc)=[^&#]/i;

const isOn = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/** `thefork` for `www.thefork.co.uk`: the name before a country or generic domain. */
const siteName = (host: string) =>
  host
    .replace(/\.(co|com)\.[a-z]{2}$|\.[a-z]+$/, '')
    .split('.')
    .at(-1) ?? '';

function linkType(host: string, path: string): StopLinkType {
  const isMaps =
    isOn(host, 'maps.app.goo.gl') ||
    /(^|\.)maps\.google\.[a-z.]+$/.test(host) ||
    (/^(www\.)?google\.[a-z.]+$|^goo\.gl$/.test(host) && /^\/maps(\/|\?|$)/.test(path));
  if (isMaps) return 'google_maps';
  if (isOn(host, 'booking.com')) return 'booking';
  return RESERVATION_SITES.includes(siteName(host)) ? 'reservation' : 'website';
}

/**
 * A pasted link with its type, and whether it looks affiliated (the creator can correct it).
 * Takes the address out of a shared text (« Sorbillo https://… ») and adds a missing `https://`.
 * Null when there is no web address. Read by hand: React Native's `URL` accepts anything.
 */
export function parseLink(text: string): StopLink | null {
  const shared = text.match(/https?:\/\/\S+/i)?.[0];
  const url = shared ?? `https://${text.trim()}`;
  const parts = url.match(/^https?:\/\/((?:[a-z0-9-]+\.)+[a-z]{2,})(?::\d+)?([/?#]\S*)?$/i);
  if (!parts || url.length > 2000) return null;
  const host = parts[1].toLowerCase();
  const path = parts[2] ?? '';
  return {
    url,
    type: linkType(host, path),
    isAffiliate:
      AFFILIATE_PARAMS.test(path) || AFFILIATE_DOMAINS.some((domain) => isOn(host, domain)),
  };
}

/** « thefork.fr/restaurant/sorbillo »: the address without what everybody skips. */
export const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '');
