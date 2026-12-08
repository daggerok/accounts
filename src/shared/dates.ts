/// <reference lib="esnext" />
// Calendar arithmetic on ISO dates (YYYY-MM-DD), done in UTC so a time zone never moves a day

/** an ISO date `n` days later (earlier for negative) */
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** an ISO date `n` months later (earlier for negative), the day clamped to the month's last day */
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}

/** a date as a count of days since 1970-01-01 (UTC): the position of a date on a chart's time axis */
export const dayNumber = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / 86400000;

/** the ISO date of a day number (rounded down to its day) */
export const dayDate = (day: number): string => new Date(Math.floor(day) * 86400000).toISOString().slice(0, 10);
