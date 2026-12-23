import { describe, expect, it } from 'vitest';
import { CalEvent, deleteOccurrence, editOccurrence, expand, Occurrence, Patch } from '../src/lib/events';

// 2027-01-03 is a Sunday.
const mock: CalEvent = {
  id: 'mock',
  title: 'Mock test',
  day: '2027-01-03',
  start: 840,
  end: 1020,
  color: 'tomato',
  repeat: { freq: 'weekly', skip: [] },
};

const days = (events: CalEvent[], first = '2027-01-01', last = '2027-02-06') =>
  expand(events, first, last)
    .map((o) => `${o.day} ${o.start}`)
    .sort();

const occ = (events: CalEvent[], day: string): Occurrence => {
  const found = expand(events, day, day).find((o) => o.day === day);
  if (!found) throw new Error(`no occurrence on ${day}`);
  return found;
};

describe('expand', () => {
  it('repeats weekly on the first day’s weekday', () => {
    expect(days([mock])).toEqual([
      '2027-01-03 840',
      '2027-01-10 840',
      '2027-01-17 840',
      '2027-01-24 840',
      '2027-01-31 840',
    ]);
  });

  it('repeats on weekdays only', () => {
    const ev: CalEvent = { ...mock, repeat: { freq: 'weekdays', skip: [] } };
    expect(days([ev], '2027-01-03', '2027-01-09')).toHaveLength(5);
  });

  it('stops at until and honours skipped days', () => {
    const ev: CalEvent = { ...mock, repeat: { freq: 'weekly', until: '2027-01-24', skip: ['2027-01-10'] } };
    expect(days([ev])).toEqual(['2027-01-03 840', '2027-01-17 840', '2027-01-24 840']);
  });

  it('never draws anything before the first day', () => {
    expect(days([mock], '2026-12-01', '2027-01-02')).toEqual([]);
  });
});

describe('editing a repeating event', () => {
  it('"this event" moves one occurrence and leaves the rest', () => {
    const next = editOccurrence([mock], occ([mock], '2027-01-17'), { day: '2027-01-16' }, 'this');
    expect(days(next)).toEqual([
      '2027-01-03 840',
      '2027-01-10 840',
      '2027-01-16 840',
      '2027-01-24 840',
      '2027-01-31 840',
    ]);
  });

  it('"this and following" moves Sunday to Saturday from that week on', () => {
    const next = editOccurrence([mock], occ([mock], '2027-01-17'), { day: '2027-01-16' }, 'following');
    expect(days(next)).toEqual([
      '2027-01-03 840',
      '2027-01-10 840',
      '2027-01-16 840',
      '2027-01-23 840',
      '2027-01-30 840',
      '2027-02-06 840',
    ]);
    expect(next).toHaveLength(2);
  });

  it('"this and following" on the first occurrence is the same as "all"', () => {
    const a = editOccurrence([mock], occ([mock], '2027-01-03'), { start: 600, end: 780 }, 'following');
    const b = editOccurrence([mock], occ([mock], '2027-01-03'), { start: 600, end: 780 }, 'all');
    expect(days(a)).toEqual(days(b));
    expect(a).toHaveLength(1);
  });

  it('"all events" shifts the whole series and its skipped days', () => {
    const skipped: CalEvent = { ...mock, repeat: { freq: 'weekly', skip: ['2027-01-10'] } };
    const next = editOccurrence([skipped], occ([skipped], '2027-01-17'), { day: '2027-01-18', start: 600, end: 660 }, 'all');
    expect(days(next)).toEqual(['2027-01-04 600', '2027-01-18 600', '2027-01-25 600', '2027-02-01 600']);
  });

  it('a moved occurrence follows its series into the new tail', () => {
    const moved = editOccurrence([mock], occ([mock], '2027-01-24'), { start: 600, end: 780 }, 'this');
    const next = editOccurrence(moved, occ(moved, '2027-01-17'), { day: '2027-01-16' }, 'following');
    const override = next.find((e) => e.originalDay);
    const tail = next.find((e) => e.repeat && e.id !== 'mock');
    expect(override?.seriesId).toBe(tail?.id);
    expect(override?.originalDay).toBe('2027-01-23');
    // Only its time was changed, so it moves to Saturday and keeps 10 am.
    expect(days(next)).toContain('2027-01-23 600');
    expect(days(next)).not.toContain('2027-01-23 840');
    expect(days(next)).not.toContain('2027-01-24 600');
  });

  it('an occurrence on its own day stays there when the series moves', () => {
    const moved = editOccurrence([mock], occ([mock], '2027-01-24'), { day: '2027-01-27' }, 'this');
    const next = editOccurrence(moved, occ(moved, '2027-01-17'), { day: '2027-01-18' }, 'following');
    expect(days(next)).toContain('2027-01-27 840');
    expect(days(next)).not.toContain('2027-01-25 840');
  });

  // The editor sends every field, changed or not.
  const full = (o: Occurrence, p: Patch): Patch => ({ title: o.title, day: o.day, start: o.start, end: o.end, color: o.color, ...p });

  it('renaming a moved occurrence with "all" renames everything and moves nothing', () => {
    const moved = editOccurrence([mock], occ([mock], '2027-01-10'), { day: '2027-01-11', start: 600, end: 660 }, 'this');
    const box = occ(moved, '2027-01-11');
    const next = editOccurrence(moved, box, full(box, { title: 'Full test' }), 'all');
    expect(days(next)).toEqual(days(moved));
    expect(expand(next, '2027-01-01', '2027-02-06').every((o) => o.title === 'Full test')).toBe(true);
  });

  it('dragging a moved occurrence with "all" leaves it where it was dropped', () => {
    const moved = editOccurrence([mock], occ([mock], '2027-01-10'), { day: '2027-01-11' }, 'this');
    const next = editOccurrence(moved, occ(moved, '2027-01-11'), { day: '2027-01-12', start: 600, end: 660 }, 'all');
    expect(days(next)).toContain('2027-01-12 600');
    expect(days(next)).toContain('2027-01-18 600');
  });

  it.each(['all', 'following'] as const)('a weekday series never loses a day to a Saturday drag (%s)', (scope) => {
    const work: CalEvent = { ...mock, day: '2027-01-04', repeat: { freq: 'weekdays', skip: [] } };
    const next = editOccurrence([work], occ([work], '2027-01-08'), { day: '2027-01-09' }, scope);
    expect(days(next)).toEqual(days([work]));
  });

  it('daily to weekly keeps the weekday the user was looking at', () => {
    const daily: CalEvent = { ...mock, day: '2027-01-04', repeat: { freq: 'daily', skip: [] } };
    const next = editOccurrence([daily], occ([daily], '2027-01-13'), { repeat: { freq: 'weekly' } }, 'all');
    expect(days(next)).toEqual(['2027-01-06 840', '2027-01-13 840', '2027-01-20 840', '2027-01-27 840', '2027-02-03 840']);
  });

  it('stopping the repeat for "all" keeps the box being edited', () => {
    const next = editOccurrence([mock], occ([mock], '2027-01-17'), { repeat: null }, 'all');
    expect(days(next)).toEqual(['2027-01-17 840']);
  });

  it('stopping the repeat for "this and following" leaves one event there', () => {
    const next = editOccurrence([mock], occ([mock], '2027-01-17'), { repeat: null }, 'following');
    expect(days(next)).toEqual(['2027-01-03 840', '2027-01-10 840', '2027-01-17 840']);
  });
});

describe('deleting a repeating event', () => {
  it('"this event" removes one day', () => {
    const next = deleteOccurrence([mock], occ([mock], '2027-01-10'), 'this');
    expect(days(next)).not.toContain('2027-01-10 840');
    expect(days(next)).toHaveLength(4);
  });

  it('"this and following" ends the series the day before', () => {
    const next = deleteOccurrence([mock], occ([mock], '2027-01-17'), 'following');
    expect(days(next)).toEqual(['2027-01-03 840', '2027-01-10 840']);
  });

  it('"all events" removes the series and its moved occurrences', () => {
    const moved = editOccurrence([mock], occ([mock], '2027-01-24'), { start: 600, end: 780 }, 'this');
    expect(deleteOccurrence(moved, occ(moved, '2027-01-24'), 'all')).toEqual([]);
  });

  it('deleting a moved occurrence keeps its original day skipped', () => {
    const moved = editOccurrence([mock], occ([mock], '2027-01-24'), { start: 600, end: 780 }, 'this');
    const next = deleteOccurrence(moved, occ(moved, '2027-01-24'), 'this');
    expect(days(next)).toHaveLength(4);
    expect(days(next)).not.toContain('2027-01-24 840');
  });
});
