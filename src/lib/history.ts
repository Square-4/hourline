// Undo and redo. Every change stores the list it replaced, so one undo
// reverts one user action, however many records that action touched
// (a "this and following" edit changes two records and possibly overrides).

import type { CalEvent } from './events';

const LIMIT = 100;

export interface History {
  events: CalEvent[];
  past: CalEvent[][];
  future: CalEvent[][];
}

export type HistoryAction =
  | { type: 'change'; events: CalEvent[]; label: string }
  | { type: 'undo' }
  | { type: 'redo' }
  /** From storage or another tab: replaces the list without an undo step. */
  | { type: 'replace'; events: CalEvent[] };

export function historyReducer(state: History, action: HistoryAction): History {
  switch (action.type) {
    case 'change':
      if (action.events === state.events) return state;
      return { events: action.events, past: [...state.past, state.events].slice(-LIMIT), future: [] };
    case 'undo': {
      if (!state.past.length) return state;
      const previous = state.past[state.past.length - 1];
      return { events: previous, past: state.past.slice(0, -1), future: [state.events, ...state.future] };
    }
    case 'redo': {
      if (!state.future.length) return state;
      const [next, ...rest] = state.future;
      return { events: next, past: [...state.past, state.events], future: rest };
    }
    case 'replace':
      return { events: action.events, past: [], future: [] };
  }
}
