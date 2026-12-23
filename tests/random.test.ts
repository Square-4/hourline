import { describe, expect, it } from 'vitest';
import { addDays, snap } from '../src/lib/dates';
import { CalEvent, COLORS, deleteOccurrence, editOccurrence, expand, Freq, Occurrence, Patch, Scope } from '../src/lib/events';
import { layoutDay } from '../src/lib/layout';
import { isEvent } from '../src/lib/storage';

// Random edits with a fixed seed: every run tries the same sequences, so a
// failure can be repeated. Each step checks what must hold for any edit.
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

const FIRST = '2027-01-01';
const LAST = '2027-03-14';
const FREQS: Freq[] = ['daily', 'weekdays', 'weekly'];
const SCOPES: Scope[] = ['this', 'following', 'all'];
const line = (o: Occurrence) => `${o.day} ${o.start}-${o.end} ${o.title} ${o.color}`;
const lines = (events: CalEvent[], keep: (o: Occurrence) => boolean = () => true) =>
  expand(events, FIRST, LAST).filter(keep).map(line).sort();

describe('random edits', () => {
  it('hold every rule over 2,000 steps', () => {
    for (let run = 0; run < 100; run++) {
      const rnd = random(run + 1);
      const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];
      const time = () => {
        const start = snap(rnd() * 1320);
        return { start, end: start + 15 * (1 + Math.floor(rnd() * 8)) };
      };
      let events: CalEvent[] = FREQS.map((freq, i) => ({
        id: freq,
        title: freq,
        day: addDays('2027-01-04', i),
        ...time(),
        color: pick(COLORS),
        repeat: { freq, skip: [] },
      }));

      for (let step = 0; step < 20; step++) {
        const boxes = expand(events, '2027-01-10', '2027-02-28');
        if (!boxes.length) break;
        const occ = pick(boxes);
        const scope = pick(SCOPES);
        const before = events;
        const frozen = JSON.stringify(events);
        const where = `run ${run} step ${step} ${scope}`;

        if (rnd() < 0.2) {
          events = deleteOccurrence(events, occ, scope);
          expect(expand(events, FIRST, LAST).some((o) => o.key === occ.key), where).toBe(false);
        } else {
          const freq = before.find((e) => e.id === occ.seriesId)?.repeat?.freq;
          const p: Patch = { title: occ.title, color: occ.color, day: occ.day, start: occ.start, end: occ.end };
          if (rnd() < 0.5) Object.assign(p, time());
          if (rnd() < 0.3) p.title = `t${step}`;
          // The app only offers "this event" for a day change on daily and weekday series.
          if (rnd() < 0.5 && (scope === 'this' || !freq || freq === 'weekly')) p.day = addDays(occ.day, Math.floor(rnd() * 13) - 6);
          events = editOccurrence(events, occ, p, scope);
          // The box ends up exactly where, and as, the user left it.
          expect(lines(events), where).toContain(`${p.day} ${p.start}-${p.end} ${p.title} ${p.color}`);
        }

        const mine = (o: Occurrence) => o.eventId === occ.eventId || (!!occ.seriesId && o.seriesId === occ.seriesId);
        // Other events never change.
        const after = new Set(lines(events));
        const lost = lines(before, (o) => !mine(o)).filter((l) => !after.has(l));
        // "This event" changes one box; "following" leaves earlier ones alone.
        if (occ.seriesId && scope !== 'all') {
          const kept = lines(before, (o) => mine(o) && (scope === 'this' ? o.key !== occ.key : o.occurrenceDay < occ.occurrenceDay));
          lost.push(...kept.filter((l) => !after.has(l)));
        }
        expect(lost, where).toEqual([]);
        // The old list is untouched (undo depends on it), ids are unique, and it can be saved.
        expect(JSON.stringify(before), where).toBe(frozen);
        expect(new Set(events.map((e) => e.id)).size, where).toBe(events.length);
        expect(events.every(isEvent), where).toBe(true);
      }
    }
  }, 60_000);

  it('never let two events share the same space in the grid', () => {
    const rnd = random(99);
    const clashes: unknown[] = [];
    for (let run = 0; run < 500; run++) {
      const spans = Array.from({ length: 1 + Math.floor(rnd() * 12) }, (_, i) => {
        const start = snap(rnd() * 1380);
        return { id: `e${i}`, start, end: Math.min(1440, start + 15 * (1 + Math.floor(rnd() * 12))) };
      });
      const placed = layoutDay(spans);
      for (const a of spans)
        for (const b of spans) {
          const p = placed.get(a.id)!;
          const q = placed.get(b.id)!;
          const apart = p.column + p.span <= q.column || q.column + q.span <= p.column;
          if (p.column + p.span > p.columns) clashes.push(['too wide', a]);
          if (a.id !== b.id && a.start < b.end && b.start < a.end && !apart) clashes.push([a, b]);
        }
    }
    expect(clashes).toEqual([]);
  });
});
