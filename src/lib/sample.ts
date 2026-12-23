// First-run sample week, built around today so the grid never opens empty.

import { addDays, startOfWeek, today } from './dates';
import { CalEvent, newId } from './events';

export function sampleEvents(): CalEvent[] {
  const sun = startOfWeek(today());
  const mon = addDays(sun, 1);
  const wed = addDays(sun, 3);
  const h = (hours: number) => hours * 60;
  return [
    { id: newId(), title: 'Mock test', day: sun, start: h(14), end: h(17), color: 'tomato', repeat: { freq: 'weekly', skip: [] } },
    { id: newId(), title: 'Physics revision', day: mon, start: h(6), end: h(7.5), color: 'teal', repeat: { freq: 'weekdays', skip: [] } },
    { id: newId(), title: 'Chemistry lecture', day: wed, start: h(10), end: h(12), color: 'grape' },
    { id: newId(), title: 'Doubt session', day: wed, start: h(11), end: h(12.5), color: 'sky' },
    { id: newId(), title: 'Lunch', day: wed, start: h(11.5), end: h(12.25), color: 'amber' },
    { id: newId(), title: 'Walk', day: addDays(sun, 5), start: h(18), end: h(18.75), color: 'slate' },
  ];
}
