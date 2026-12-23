// The URL holds the view and the date, e.g. #/week/2027-01-06, so reload,
// back/forward and shared links land on the same screen. A hash route works
// on GitHub Pages without server rewrites.

import { addDays, isDayKey, startOfWeek, today } from './dates';

export type View = 'day' | '3day' | 'week';
export const VIEWS: View[] = ['day', '3day', 'week'];
export const VIEW_LABEL: Record<View, string> = { day: 'Day', '3day': '3 days', week: 'Week' };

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
  if (r.view === '3day') return [r.date, addDays(r.date, 1), addDays(r.date, 2)];
  const first = startOfWeek(r.date);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
}

export function step(r: Route, dir: 1 | -1): Route {
  const n = r.view === 'day' ? 1 : r.view === '3day' ? 3 : 7;
  return { ...r, date: addDays(r.date, n * dir) };
}
