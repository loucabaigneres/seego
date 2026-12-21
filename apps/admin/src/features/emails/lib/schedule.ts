/** Next Thursday at 18:00 (browser time), the usual newsletter slot. */
export function nextThursdayEvening(now = new Date()): Date {
  const date = new Date(now);
  date.setDate(now.getDate() + ((4 - now.getDay() + 7) % 7));
  date.setHours(18, 0, 0, 0);
  // Thursday, already past (or about to be): the one after.
  if (date.getTime() - now.getTime() < 10 * 60 * 1000) date.setDate(date.getDate() + 7);
  return date;
}

/** Value of a `datetime-local` input, in browser time. */
export function toDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
