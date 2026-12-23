// Days are local calendar days written as 'YYYY-MM-DD' ("day keys").
// Times inside a day are minutes from midnight (0..1440).

export const MINUTES_IN_DAY = 24 * 60;
export const SNAP = 15;

const pad = (n: number) => String(n).padStart(2, '0');

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Real calendar days from 1900 to 2199. The limit keeps every key four
 *  digits long, so keys can be compared as text. */
export function isDayKey(s: unknown): s is string {
  return typeof s === 'string' && /^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(s) && dayKey(parseDay(s)) === s;
}

export function addDays(key: string, n: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Whole days from a to b (b - a). Uses noon to stay clear of clock changes. */
export function daysBetween(a: string, b: string): number {
  const da = parseDay(a);
  const db = parseDay(b);
  da.setHours(12);
  db.setHours(12);
  return Math.round((db.getTime() - da.getTime()) / 86_400_000);
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekday(key: string): number {
  return parseDay(key).getDay();
}

/** Weeks start on Sunday, as in the reference app's default. */
export function startOfWeek(key: string): string {
  return addDays(key, -weekday(key));
}

export function today(): string {
  return dayKey(new Date());
}

export function nowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

export function snap(minutes: number, step = SNAP): number {
  return Math.round(minutes / step) * step;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** 'HH:MM' for <input type="time">. */
export function toTimeInput(minutes: number): string {
  if (minutes >= MINUTES_IN_DAY) return '23:59';
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export function fromTimeInput(value: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  // 23:59 is how the end-of-day boundary is shown in a time input.
  return h === 23 && min === 59 ? MINUTES_IN_DAY : h * 60 + min;
}

/** '9am', '2:30pm', as a short label on an event. */
export function formatTime(minutes: number): string {
  const m = minutes % MINUTES_IN_DAY;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const suffix = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return mm === 0 ? `${h12}${suffix}` : `${h12}:${pad(mm)}${suffix}`;
}

export function formatHourLabel(hour: number): string {
  if (hour === 0) return '';
  const suffix = hour < 12 ? 'AM' : 'PM';
  return `${hour % 12 === 0 ? 12 : hour % 12} ${suffix}`;
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', opts);
const monthYear = fmt({ month: 'long', year: 'numeric' });
const monthShort = fmt({ month: 'short' });
const weekdayShort = fmt({ weekday: 'short' });
const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export const formatWeekday = (key: string) => weekdayShort.format(parseDay(key));
export const formatLongDate = (key: string) => longDate.format(parseDay(key));

export const formatMonth = (key: string) => monthYear.format(parseDay(key));

/** Short title for narrow screens: 'Jan 2027' or 'Dec – Jan'. */
export function formatRangeShort(first: string, last: string): string {
  const a = parseDay(first);
  const b = parseDay(last);
  if (a.getMonth() === b.getMonth()) return `${monthShort.format(a)} ${a.getFullYear()}`;
  return `${monthShort.format(a)} – ${monthShort.format(b)}`;
}

/** Title for a range of days: 'January 2027' or 'Dec 2026 – Jan 2027'. */
export function formatRangeTitle(first: string, last: string): string {
  const a = parseDay(first);
  const b = parseDay(last);
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return monthYear.format(a);
  if (a.getFullYear() === b.getFullYear())
    return `${monthShort.format(a)} – ${monthShort.format(b)} ${b.getFullYear()}`;
  return `${monthShort.format(a)} ${a.getFullYear()} – ${monthShort.format(b)} ${b.getFullYear()}`;
}
