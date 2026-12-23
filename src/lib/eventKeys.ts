// What a key press on a focused event means. Every mouse drag has a keyboard
// version here, and all views share it.

import { addDays, MINUTES_IN_DAY, SNAP } from './dates';
import type { Occurrence, Patch } from './events';

export type EventKeyAction = { type: 'delete' } | { type: 'open' } | { type: 'change'; patch: Patch } | { type: 'focus'; key: string };

type KeyInfo = Pick<KeyboardEvent, 'key' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'>;

export function eventKeyAction(e: KeyInfo, occ: Occurrence, all: Occurrence[]): EventKeyAction | null {
  if (e.ctrlKey || e.metaKey) return null;
  if (e.key === 'Delete' || e.key === 'Backspace') return { type: 'delete' };
  if (e.altKey) {
    const patch = movePatch(e, occ);
    return patch && { type: 'change', patch };
  }
  if (e.shiftKey) return null;
  if (e.key.toLowerCase() === 'e') return { type: 'open' };
  const key = neighbour(e.key, occ, all);
  return key ? { type: 'focus', key } : null;
}

function movePatch(e: KeyInfo, { day, start, end }: Occurrence): Patch | null {
  const by = { ArrowUp: -SNAP, ArrowDown: SNAP }[e.key];
  if (by) {
    if (end + by > MINUTES_IN_DAY) return null;
    if (e.shiftKey) return end + by >= start + SNAP ? { end: end + by } : null;
    return start + by >= 0 ? { start: start + by, end: end + by } : null;
  }
  const days = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  return days && !e.shiftKey ? { day: addDays(day, days) } : null;
}

/** Up/Down: the event before or after, in time order. Left/Right: the event
 *  closest in time on the nearest earlier or later day that has one. */
function neighbour(arrow: string, occ: Occurrence, all: Occurrence[]): string | null {
  const sorted = inOrder(all);
  const at = sorted.findIndex((o) => o.key === occ.key);
  if (arrow === 'ArrowUp') return sorted[at - 1]?.key ?? null;
  if (arrow === 'ArrowDown') return sorted[at + 1]?.key ?? null;
  if (arrow !== 'ArrowLeft' && arrow !== 'ArrowRight') return null;
  const day =
    arrow === 'ArrowRight'
      ? sorted.find((o) => o.day > occ.day)?.day
      : sorted.filter((o) => o.day < occ.day).pop()?.day;
  const near = sorted
    .filter((o) => o.day === day)
    .sort((a, b) => Math.abs(a.start - occ.start) - Math.abs(b.start - occ.start));
  return near[0]?.key ?? null;
}

export function inOrder(list: Occurrence[]): Occurrence[] {
  return [...list].sort((a, b) => a.day.localeCompare(b.day) || a.start - b.start || b.end - a.end || a.key.localeCompare(b.key));
}
