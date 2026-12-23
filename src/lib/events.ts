// The data model and every change to it, as pure functions.
//
// A repeating event is ONE stored record (the "series") with a repeat rule.
// Its occurrences are computed for the days on screen and never stored.
// Changing one occurrence stores an "override": a normal event that points
// back to its series (seriesId + originalDay), while the series skips that day.

import { addDays, daysBetween, formatLongDate, formatTime, weekday } from './dates';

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

/** What a screen reader says for an event. It starts with exactly the text on
 *  screen, so voice control works by reading that text out. */
export function eventLabel(o: Occurrence, shows: 'title-time' | 'time-title' | 'start-title' = 'title-time'): string {
  const title = o.title || '(No title)';
  const range = `${formatTime(o.start)} – ${formatTime(o.end)}`;
  const rest = `${formatLongDate(o.day)}${o.seriesId ? ', repeating' : ''}`;
  if (shows === 'time-title') return `${range} ${title}, ${rest}`;
  if (shows === 'start-title') return `${formatTime(o.start)} ${title}, until ${formatTime(o.end)}, ${rest}`;
  return `${title}, ${range}, ${rest}`;
}

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `e${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

function occursOn(freq: Freq, firstWeekday: number, wd: number): boolean {
  if (freq === 'daily') return true;
  if (freq === 'weekdays') return wd >= 1 && wd <= 5;
  return wd === firstWeekday;
}

/** Every box to draw between `first` and `last` (inclusive). */
export function expand(events: CalEvent[], first: string, last: string): Occurrence[] {
  const out: Occurrence[] = [];
  // Work out the days once; every series then only compares text and numbers.
  const range: { day: string; wd: number }[] = [];
  for (let day = first, wd = weekday(first); day <= last; day = addDays(day, 1), wd = (wd + 1) % 7) range.push({ day, wd });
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
    const firstWeekday = weekday(ev.day);
    for (const { day: d, wd } of range) {
      if (d >= from && d <= to && occursOn(ev.repeat.freq, firstWeekday, wd) && !skip.has(d))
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

/**
 * The fields that really differ from the box being edited. The editor sends
 * every field, and a moved occurrence can differ from its series, so copying
 * unchanged fields would push one occurrence's time onto the whole series.
 */
function changedFields(occ: Occurrence, p: Patch): Patch {
  const c: Patch = {};
  if (p.title !== undefined && p.title !== occ.title) c.title = p.title;
  if (p.color !== undefined && p.color !== occ.color) c.color = p.color;
  if (p.day !== undefined && p.day !== occ.day) c.day = p.day;
  const start = p.start ?? occ.start;
  const end = p.end ?? occ.end;
  if (start !== occ.start || end !== occ.end) Object.assign(c, { start, end });
  if (p.repeat !== undefined) c.repeat = p.repeat;
  return c;
}

export function editOccurrence(events: CalEvent[], occ: Occurrence, p: Patch, scope: Scope): CalEvent[] {
  const series = occ.seriesId ? events.find((e) => e.id === occ.seriesId) : undefined;
  if (!series?.repeat) return updateSingle(events, occ.eventId, p);
  const old = series.repeat;
  const D = occ.occurrenceDay;
  const c = changedFields(occ, p);

  if (scope === 'this') {
    if (occ.eventId !== series.id) return updateSingle(events, occ.eventId, c);
    const override: CalEvent = {
      ...applyFields(series, c),
      id: newId(),
      day: c.day ?? D,
      repeat: undefined,
      seriesId: series.id,
      originalDay: D,
    };
    return [...events.map((e) => (e.id === series.id ? { ...e, repeat: { ...old, skip: [...old.skip, D] } } : e)), override];
  }

  const rule = c.repeat === undefined ? old : c.repeat;
  const whole = scope === 'all' || D <= series.day;
  const inScope = (e: CalEvent) => e.seriesId === series.id && (whole || e.originalDay! >= D);

  if (!rule) {
    // Stop repeating: the edited box stays as one plain event.
    const { title, start, end, color } = occ;
    const single: CalEvent = {
      ...applyFields({ ...series, title, start, end, color }, c),
      id: whole ? series.id : newId(),
      day: c.day ?? occ.day,
      repeat: undefined,
    };
    const rest = events.filter((e) => !inScope(e));
    return whole
      ? rest.map((e) => (e.id === series.id ? single : e))
      : [...rest.map((e) => (e.id === series.id ? { ...e, repeat: endBefore(old, D) } : e)), single];
  }

  // A weekly series moves by as many days as the dragged box did. Daily and
  // weekday series have no single weekday to move, so only their time changes.
  const delta = c.day && (old.freq === 'weekly' || c.repeat) ? daysBetween(occ.day, c.day) : 0;
  let firstDay = shift(whole ? series.day : D, delta)!;
  if (c.repeat && rule.freq === 'weekly') {
    // "Weekly on Wed" must land on Wednesdays, whatever day the series began.
    while (weekday(firstDay) !== weekday(c.day ?? occ.day)) firstDay = addDays(firstDay, 1);
  }

  const target: CalEvent = {
    ...applyFields(series, c),
    id: whole ? series.id : newId(),
    day: firstDay,
    repeat: {
      freq: rule.freq,
      until: shift(old.until, delta),
      skip: old.skip.filter((d) => whole || d >= D).map((d) => shift(d, delta)!),
    },
  };

  // Moved occurrences follow their series. A change reaches one if it is the
  // box being edited, or if it still had the series' own value.
  const follow = (e: CalEvent): CalEvent => {
    const edited = e.id === occ.eventId;
    const next: CalEvent = { ...e, seriesId: target.id, originalDay: shift(e.originalDay, delta) };
    if (c.title !== undefined && (edited || e.title === series.title)) next.title = c.title;
    if (c.color !== undefined && (edited || e.color === series.color)) next.color = c.color;
    if (c.start !== undefined && (edited || (e.start === series.start && e.end === series.end)))
      Object.assign(next, { start: c.start, end: c.end });
    if (edited) next.day = c.day ?? e.day;
    else if (e.day === e.originalDay) next.day = shift(e.day, delta)!;
    return next;
  };

  const next = events.map((e) => {
    if (e.id === series.id) return whole ? target : { ...e, repeat: endBefore(old, D) };
    return inScope(e) ? follow(e) : e;
  });
  return whole ? next : [...next, target];
}

/** The same rule, stopped the day before `day`. */
const endBefore = (r: Repeat, day: string): Repeat => ({
  ...r,
  until: addDays(day, -1),
  skip: r.skip.filter((d) => d < day),
});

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
        ? { ...e, repeat: endBefore(series.repeat!, D) }
        : e,
    );
}
