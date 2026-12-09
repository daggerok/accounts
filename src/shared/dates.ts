/// <reference lib="esnext" />
// Calendar arithmetic on ISO dates (YYYY-MM-DD), done in UTC so a time zone never moves a day, and the few date and time
// helpers every part shares (review TS6). Which "today" a read needs: Fidelity's and ADP's days are New York days
// (`nyDay`), what the owner sees and saves is his own local day (`localToday`)

/** a number of two digits at least: 7 -> "07" */
export const two = (n: number): string => String(n).padStart(2, '0');

/** "10/9/2026" (MM/DD/YYYY, US) -> "2026-10-09"; '' when it is not such a day */
export function isoFromUs(us: unknown): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(us ?? ''));
  return m ? `${m[3]}-${two(Number(m[1]))}-${two(Number(m[2]))}` : '';
}

/** the owner's calendar date (local time), ISO */
export const localToday = (now: Date = new Date()): string => `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;

/** the local hh:mm of a moment, for the script's panel lines */
export const clock = (ms: number): string => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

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


const NY_DAY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
/** the New York calendar day (YYYY-MM-DD) of a moment: the last day a read asks for, the day a balance belongs to */
export function nyDay(now: Date): string {
  const parts = NY_DAY.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
