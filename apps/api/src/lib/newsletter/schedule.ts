/** Shortest notice for a scheduled newsletter: leaves time to notice a mistake and cancel. */
export const MIN_SCHEDULE_DELAY_MS = 5 * 60 * 1000;
/** Furthest date accepted: the texts and data are frozen when the e-mail is scheduled. */
export const MAX_SCHEDULE_DELAY_MS = 30 * 24 * 3600 * 1000;

type BroadcastState = { status: string; scheduled_at: string | null };

/** When a broadcast waits for its date, that date (ISO); null once sending, sent or a draft. */
export function pendingSchedule(broadcast: BroadcastState, now = new Date()): string | null {
  if (broadcast.status === 'draft' || broadcast.status === 'sent' || !broadcast.scheduled_at) {
    return null;
  }
  const date = new Date(broadcast.scheduled_at);
  return date.getTime() > now.getTime() ? date.toISOString() : null;
}

/** Why a date cannot be used, or null when it can. */
export function scheduleIssue(date: Date, now = new Date()): string | null {
  const delay = date.getTime() - now.getTime();
  if (delay < MIN_SCHEDULE_DELAY_MS) return 'Choisis une date au moins 5 minutes plus tard.';
  if (delay > MAX_SCHEDULE_DELAY_MS) return 'Choisis une date dans les 30 prochains jours.';
  return null;
}
