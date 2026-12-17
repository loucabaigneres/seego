const dateTimeFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** Formats an ISO date coming from the API (no superjson: dates cross the wire as strings). */
export function formatDateTime(value: string | Date) {
  return dateTimeFormat.format(new Date(value));
}

const fullDateTimeFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'full',
  timeStyle: 'short',
});

/** Date with its weekday ("jeudi 17 décembre 2026 à 18:00"), for a date to check carefully. */
export function formatFullDateTime(value: string | Date) {
  return fullDateTimeFormat.format(new Date(value));
}
