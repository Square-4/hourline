import { describe, expect, it } from 'vitest';
import { CalEvent } from '../src/lib/events';
import { History, historyReducer } from '../src/lib/history';

const ev = (id: string): CalEvent => ({ id, title: id, day: '2027-01-04', start: 540, end: 600, color: 'teal' });
const empty: History = { events: [], past: [], future: [] };

describe('history', () => {
  it('undoes and redoes one change at a time', () => {
    let s = historyReducer(empty, { type: 'change', events: [ev('a')], label: 'add' });
    s = historyReducer(s, { type: 'change', events: [ev('a'), ev('b')], label: 'add' });
    s = historyReducer(s, { type: 'undo' });
    expect(s.events.map((e) => e.id)).toEqual(['a']);
    s = historyReducer(s, { type: 'redo' });
    expect(s.events.map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('drops the redo list after a new change', () => {
    let s = historyReducer(empty, { type: 'change', events: [ev('a')], label: 'add' });
    s = historyReducer(s, { type: 'undo' });
    s = historyReducer(s, { type: 'change', events: [ev('c')], label: 'add' });
    expect(s.future).toEqual([]);
  });

  it('does nothing when there is nothing to undo', () => {
    expect(historyReducer(empty, { type: 'undo' })).toBe(empty);
  });

  it('replacing from another tab clears history', () => {
    let s = historyReducer(empty, { type: 'change', events: [ev('a')], label: 'add' });
    s = historyReducer(s, { type: 'replace', events: [ev('z')] });
    expect(s).toEqual({ events: [ev('z')], past: [], future: [] });
  });
});
