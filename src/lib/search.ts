// Search over event titles. A repeating event gives one result: its next
// occurrence, or its last one if it has ended.

import { addDays } from './dates';
import { CalEvent, expand, Occurrence } from './events';
import { inOrder } from './eventKeys';

const LIMIT = 30;

export function searchEvents(events: CalEvent[], query: string, today: string): Occurrence[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const upcoming: Occurrence[] = [];
  const past: Occurrence[] = [];
  for (const ev of events) {
    if (!ev.title.toLowerCase().includes(q)) continue;
    const from = ev.day > today ? ev.day : today;
    const next = expand([ev], from, addDays(from, 60))[0];
    if (next) upcoming.push(next);
    else {
      const end = ev.repeat?.until ?? ev.day;
      const last = expand([ev], addDays(end, -60), end).pop();
      if (last) past.push(last);
    }
  }
  return [...inOrder(upcoming), ...inOrder(past).reverse()].slice(0, LIMIT);
}
