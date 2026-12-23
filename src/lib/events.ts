// The data model and every change to it, as pure functions.
//
// A repeating event is ONE stored record (the "series") with a repeat rule.
// Its occurrences are computed for the days on screen and never stored.
// Changing one occurrence stores an "override": a normal event that points
// back to its series (seriesId + originalDay), while the series skips that day.

import { addDays, daysBetween, weekday } from './dates';

export const COLORS = ['teal', 'tomato', 'amber', 'grape', 'sky', 'slate'] as const;
export type Color = (typeof COLORS)[number];

export type Freq = 'daily' | 'weekdays' | 'weekly';

export interface Repeat {
  freq: Freq;
  /** Last day the series may occur on (inclusive). */
  until?: string;
  /** Days the series skips (deleted or overridden occurrences). */
  skip: string[];
}

export interface CalEvent {
  id: string;
  title: string;
  day: string;
  start: number;
  end: number;
  color: Color;
  repeat?: Repeat;
  /** Set on an override: the series it belongs to and the day it replaces. */
  seriesId?: string;
  originalDay?: string;
}

export interface Occurrence {
  /** Unique per box on screen. */
  key: string;
  /** The stored record behind this box (series or single event). */
  eventId: string;
  /** The series this box belongs to, if any. */
  seriesId?: string;
  /** The series day this box stands for (differs from `day` after a move). */
  occurrenceDay: string;
  day: string;
  start: number;
  end: number;
  title: string;
  color: Color;
}

export type Scope = 'this' | 'following' | 'all';

export interface Patch {
  title?: string;
  day?: string;
  start?: number;
  end?: number;
  color?: Color;
  /** undefined = keep the rule, null = stop repeating. */
  repeat?: Omit<Repeat, 'skip'> | null;
}

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `e${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

export function occursOn(freq: Freq, firstDay: string, day: string): boolean {
  if (freq === 'daily') return true;
  if (freq === 'weekdays') return weekday(day) >= 1 && weekday(day) <= 5;
  return weekday(day) === weekday(firstDay);
}

/** Every box to draw between `first` and `last` (inclusive). */
export function expand(events: CalEvent[], first: string, last: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const ev of events) {
    const base = { eventId: ev.id, start: ev.start, end: ev.end, title: ev.title, color: ev.color };
    if (!ev.repeat) {
      if (ev.day >= first && ev.day <= last)
        out.push({ ...base, key: ev.id, day: ev.day, seriesId: ev.seriesId, occurrenceDay: ev.originalDay ?? ev.day });
      continue;
    }
    const from = ev.day > first ? ev.day : first;
    const to = ev.repeat.until && ev.repeat.until < last ? ev.repeat.until : last;
    const skip = new Set(ev.repeat.skip);
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (occursOn(ev.repeat.freq, ev.day, d) && !skip.has(d))
        out.push({ ...base, key: `${ev.id}@${d}`, day: d, seriesId: ev.id, occurrenceDay: d });
    }
  }
  return out;
}

export function isValidTime(start: number, end: number): boolean {
  return Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end <= 1440 && end > start;
}

const shift = (day: string | undefined, delta: number) => (day && delta ? addDays(day, delta) : day);

function applyFields(ev: CalEvent, p: Patch): CalEvent {
  return {
    ...ev,
    title: p.title ?? ev.title,
    start: p.start ?? ev.start,
    end: p.end ?? ev.end,
    color: p.color ?? ev.color,
  };
}

export function addEvent(events: CalEvent[], ev: CalEvent): CalEvent[] {
  return [...events, ev];
}

/** Change a single (non-series) event. */
function updateSingle(events: CalEvent[], id: string, p: Patch): CalEvent[] {
  return events.map((ev) => {
    if (ev.id !== id) return ev;
    const next = { ...applyFields(ev, p), day: p.day ?? ev.day };
    if (p.repeat && !ev.seriesId) next.repeat = { ...p.repeat, skip: [] };
    return next;
  });
}

export function editOccurrence(events: CalEvent[], occ: Occurrence, p: Patch, scope: Scope): CalEvent[] {
  if (!occ.seriesId) return updateSingle(events, occ.eventId, p);
  const series = events.find((e) => e.id === occ.seriesId);
  if (!series?.repeat) return updateSingle(events, occ.eventId, p);
  const D = occ.occurrenceDay;
  const delta = p.day ? daysBetween(occ.day, p.day) : 0;

  if (scope === 'this') {
    if (occ.eventId !== series.id) return updateSingle(events, occ.eventId, p);
    const override: CalEvent = {
      ...applyFields(series, p),
      id: newId(),
      day: p.day ?? D,
      repeat: undefined,
      seriesId: series.id,
      originalDay: D,
    };
    return [
      ...events.map((e) =>
        e.id === series.id ? { ...e, repeat: { ...series.repeat!, skip: [...series.repeat!.skip, D] } } : e,
      ),
      override,
    ];
  }

  const rule = p.repeat === undefined ? series.repeat : p.repeat;

  if (scope === 'all' || D <= series.day) {
    // The whole series moves by the same number of days as the dragged box.
    if (!rule) {
      // Stop repeating: keep one event on the series' first day, drop overrides.
      return events
        .filter((e) => e.seriesId !== series.id)
        .map((e) => (e.id === series.id ? { ...applyFields(e, p), day: shift(e.day, delta)!, repeat: undefined } : e));
    }
    return events.map((e) => {
      if (e.id === series.id)
        return {
          ...applyFields(e, p),
          day: shift(e.day, delta)!,
          repeat: {
            freq: rule.freq,
            until: shift(rule.until, delta),
            skip: series.repeat!.skip.map((d) => shift(d, delta)!),
          },
        };
      if (e.seriesId === series.id) return { ...e, originalDay: shift(e.originalDay, delta) };
      return e;
    });
  }

  // 'following': end the old series the day before D, start a new one at D.
  const newSeriesId = newId();
  const oldRepeat: Repeat = {
    ...series.repeat,
    until: addDays(D, -1),
    skip: series.repeat.skip.filter((d) => d < D),
  };
  const tail: CalEvent = {
    ...applyFields(series, p),
    id: newSeriesId,
    day: shift(D, delta)!,
    repeat: rule
      ? {
          freq: rule.freq,
          until: shift(series.repeat.until, delta),
          skip: series.repeat.skip.filter((d) => d >= D).map((d) => shift(d, delta)!),
        }
      : undefined,
  };
  const next = events.flatMap((e): CalEvent[] => {
    if (e.id === series.id) return [{ ...e, repeat: oldRepeat }];
    if (e.seriesId === series.id && e.originalDay! >= D)
      return rule ? [{ ...e, seriesId: newSeriesId, originalDay: shift(e.originalDay, delta) }] : [];
    return [e];
  });
  return [...next, tail];
}

export function deleteOccurrence(events: CalEvent[], occ: Occurrence, scope: Scope): CalEvent[] {
  const series = occ.seriesId ? events.find((e) => e.id === occ.seriesId) : undefined;
  if (!series?.repeat) return events.filter((e) => e.id !== occ.eventId);
  const D = occ.occurrenceDay;

  if (scope === 'all' || (scope === 'following' && D <= series.day))
    return events.filter((e) => e.id !== series.id && e.seriesId !== series.id);

  if (scope === 'this') {
    return events
      .filter((e) => e.id !== occ.eventId || e.id === series.id)
      .map((e) =>
        e.id === series.id && !series.repeat!.skip.includes(D)
          ? { ...e, repeat: { ...series.repeat!, skip: [...series.repeat!.skip, D] } }
          : e,
      );
  }

  return events
    .filter((e) => !(e.seriesId === series.id && e.originalDay! >= D))
    .map((e) =>
      e.id === series.id
        ? { ...e, repeat: { ...series.repeat!, until: addDays(D, -1), skip: series.repeat!.skip.filter((d) => d < D) } }
        : e,
    );
}
