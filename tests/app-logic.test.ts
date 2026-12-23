import { describe, expect, it } from 'vitest';
import { isDayKey } from '../src/lib/dates';
import { eventKeyAction } from '../src/lib/eventKeys';
import { CalEvent, expand } from '../src/lib/events';
import { parseRoute, step, visibleDays } from '../src/lib/route';
import { searchEvents } from '../src/lib/search';
import { commandFor, SHORTCUTS } from '../src/lib/shortcuts';
import { isEvent } from '../src/lib/storage';

const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({ key: k, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...mods });
const ev = (id: string, day: string, start: number, extra: Partial<CalEvent> = {}): CalEvent => ({ id, title: id, day, start, end: start + 60, color: 'teal', ...extra });

describe('shortcuts', () => {
  it('undo and redo ignore Caps Lock', () => {
    expect(commandFor(key('z'))).toBe('undo');
    expect(commandFor(key('Z'))).toBe('undo');
    expect(commandFor(key('Z', { shiftKey: true }))).toBe('redo');
    expect(commandFor(key('z', { shiftKey: true }))).toBe('redo');
  });
  it('accept the usual Ctrl keys but leave other browser shortcuts alone', () => {
    expect(commandFor(key('z', { ctrlKey: true }))).toBe('undo');
    expect(commandFor(key('Z', { metaKey: true, shiftKey: true }))).toBe('redo');
    expect(commandFor(key('y', { ctrlKey: true }))).toBe('redo');
    for (const k of ['c', 'n', 't', 'w', 'p', 'd']) expect(commandFor(key(k, { ctrlKey: true }))).toBeNull();
    expect(commandFor(key('d', { altKey: true }))).toBeNull();
  });
  it('no key runs two commands', () => {
    const keys = SHORTCUTS.flatMap((s) => s.keys ?? []);
    expect(new Set(keys).size).toBe(keys.length);
    expect(commandFor(key('?', { shiftKey: true }))).toBe('help');
  });
});

describe('keys on an event', () => {
  const all = expand([ev('a', '2027-01-04', 540), ev('b', '2027-01-04', 700), ev('c', '2027-01-07', 690), ev('d', '2027-01-07', 60)], '2027-01-03', '2027-01-09');
  const box = (id: string) => all.find((o) => o.key === id)!;
  it('arrows walk between events', () => {
    expect(eventKeyAction(key('ArrowDown'), box('a'), all)).toEqual({ type: 'focus', key: 'b' });
    expect(eventKeyAction(key('ArrowRight'), box('b'), all)).toEqual({ type: 'focus', key: 'c' });
    expect(eventKeyAction(key('ArrowLeft'), box('d'), all)).toEqual({ type: 'focus', key: 'a' });
    expect(eventKeyAction(key('ArrowUp'), box('a'), all)).toBeNull();
  });
  it('never move or resize an event out of its day', () => {
    const top = { ...box('a'), start: 0, end: 15 };
    const bottom = { ...box('a'), start: 1425, end: 1440 };
    expect(eventKeyAction(key('ArrowUp', { altKey: true }), top, all)).toBeNull();
    expect(eventKeyAction(key('ArrowUp', { altKey: true, shiftKey: true }), top, all)).toBeNull();
    expect(eventKeyAction(key('ArrowDown', { altKey: true }), bottom, all)).toBeNull();
    expect(eventKeyAction(key('ArrowDown', { altKey: true, shiftKey: true }), bottom, all)).toBeNull();
  });
});

describe('route', () => {
  it('falls back to today for bad links', () => {
    for (const h of ['', '#/week/2027-02-30', '#/week/9999-12-31', '#/week/0001-01-01', '#/nope/x', '#/week/%00']) {
      const r = parseRoute(h);
      expect(isDayKey(r.date)).toBe(true);
      expect(visibleDays(r).length).toBeGreaterThan(0);
    }
  });
  it('month shows whole weeks and steps by month', () => {
    expect(visibleDays({ view: 'month', date: '2026-02-10' })).toHaveLength(28); // starts on a Sunday
    expect(visibleDays({ view: 'month', date: '2027-01-31' })).toHaveLength(42);
    expect(step({ view: 'month', date: '2027-01-31' }, 1).date).toBe('2027-02-01');
    expect(step({ view: 'month', date: '2027-01-31' }, -1).date).toBe('2026-12-01');
  });
  it('stops at the edge of the supported years', () => {
    const last = { view: 'day', date: '2199-12-31' } as const;
    expect(step(last, 1)).toBe(last);
    expect(step({ view: 'month', date: '1900-01-05' }, -1).date).toBe('1900-01-05');
  });
});

describe('search', () => {
  const events = [
    ev('Mock test', '2026-01-04', 840, { repeat: { freq: 'weekly', skip: [] } }),
    ev('Old test', '2026-03-01', 60),
    ev('Ended', '2026-01-04', 60, { title: 'Ended test', repeat: { freq: 'weekly', skip: [], until: '2026-02-03' } }),
    ev('Walk', '2027-01-08', 1080),
  ];
  it('gives the next occurrence first, then past ones', () => {
    expect(searchEvents(events, ' TEST ', '2027-01-06').map((o) => `${o.title} ${o.day}`)).toEqual(['Mock test 2027-01-10', 'Old test 2026-03-01', 'Ended test 2026-02-01']);
  });
  it('finds nothing for an empty or unknown query', () => {
    expect(searchEvents(events, '  ', '2027-01-06')).toEqual([]);
    expect(searchEvents(events, 'zzz', '2027-01-06')).toEqual([]);
  });
});

describe('saved data', () => {
  it('rejects broken records', () => {
    const good = ev('a', '2027-01-04', 540, { repeat: { freq: 'weekly', skip: [] } });
    expect(isEvent(good)).toBe(true);
    const bad: unknown[] = [
      null, 5, {}, { ...good, day: '2027-13-01' }, { ...good, end: 10 }, { ...good, start: NaN }, { ...good, color: 'red' },
      { ...good, repeat: null }, { ...good, repeat: { freq: 'weekly' } }, { ...good, repeat: { freq: 'yearly', skip: [] } },
      { ...good, repeat: { freq: 'daily', skip: ['x'] } }, { ...good, repeat: { freq: 'daily', skip: [], until: 'x' } }, { ...good, seriesId: 'x' },
    ];
    for (const b of bad) expect(isEvent(b), JSON.stringify(b)).toBe(false);
  });
});
