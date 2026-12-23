// The URL holds the view and the date, e.g. #/week/2027-01-06, so reload,
// back/forward and shared links land on the same screen. A hash route works
// on GitHub Pages without server rewrites.

import { addDays, dayKey, isDayKey, parseDay, startOfWeek, today } from './dates';

export type View = 'day' | 'week' | 'month' | '3day' | 'schedule';
export const VIEWS: View[] = ['day', 'week', 'month', '3day', 'schedule'];
export const VIEW_LABEL: Record<View, string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
  '3day': '3 days',
  schedule: 'Schedule',
};
/** What the arrows move by, for button labels. */
export const RANGE_NAME: Record<View, string> = {
  day: 'day',
  week: 'week',
  month: 'month',
  '3day': '3 days',
  schedule: '4 weeks',
};
const SCHEDULE_DAYS = 28;
const range = (first: string, n: number) => Array.from({ length: n }, (_, i) => addDays(first, i));

export interface Route {
  view: View;
  date: string;
}

export function defaultView(): View {
  return globalThis.matchMedia?.('(max-width: 767px)').matches ? '3day' : 'week';
}

export function parseRoute(hash: string): Route {
  const [, view, date] = hash.replace(/^#/, '').split('/');
  return {
    view: VIEWS.includes(view as View) ? (view as View) : defaultView(),
    date: date && isDayKey(date) ? date : today(),
  };
}

export const routeHash = (r: Route) => `#/${r.view}/${r.date}`;

/** The days on screen for a view. */
export function visibleDays(r: Route): string[] {
  if (r.view === 'day') return [r.date];
  if (r.view === '3day') return range(r.date, 3);
  if (r.view === 'schedule') return range(r.date, SCHEDULE_DAYS);
  if (r.view === 'week') return range(startOfWeek(r.date), 7);
  // Month: whole weeks, as many as the month touches (4 to 6).
  const month = r.date.slice(0, 7);
  const first = startOfWeek(`${month}-01`);
  let weeks = 4;
  while (addDays(first, weeks * 7).startsWith(month)) weeks++;
  return range(first, weeks * 7);
}

/** The next or previous range. Stays put at the edge of the supported years. */
export function step(r: Route, dir: 1 | -1): Route {
  let date: string;
  if (r.view === 'month') {
    const d = parseDay(`${r.date.slice(0, 7)}-01`);
    d.setMonth(d.getMonth() + dir);
    date = dayKey(d);
  } else {
    const n = { day: 1, '3day': 3, week: 7, schedule: SCHEDULE_DAYS }[r.view];
    date = addDays(r.date, n * dir);
  }
  return isDayKey(date) ? { ...r, date } : r;
}
