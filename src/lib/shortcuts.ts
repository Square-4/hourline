// The one shortcut table. App.tsx matches key presses against it and the "?"
// sheet prints it, so the two cannot disagree. Where the reference app
// documents a key on its public help page, the same key is used.

export type Command =
  | 'create'
  | 'search'
  | 'today'
  | 'next'
  | 'previous'
  | 'day'
  | 'week'
  | 'month'
  | '3day'
  | 'schedule'
  | 'undo'
  | 'redo'
  | 'help';

interface Shortcut {
  show: string;
  does: string;
  /** Plain keys that run the command from anywhere outside a text field. */
  keys?: string[];
  command?: Command;
}

export const SHORTCUTS: Shortcut[] = [
  { show: 'c', does: 'Create an event', keys: ['c'], command: 'create' },
  { show: '/', does: 'Search', keys: ['/'], command: 'search' },
  { show: 'z', does: 'Undo (Ctrl + z also works)', keys: ['z'], command: 'undo' },
  { show: 'Shift + z', does: 'Redo', keys: ['shift+z'], command: 'redo' },
  { show: 't', does: 'Go to today', keys: ['t'], command: 'today' },
  { show: 'j or n', does: 'Next range', keys: ['j', 'n'], command: 'next' },
  { show: 'k or p', does: 'Previous range', keys: ['k', 'p'], command: 'previous' },
  { show: '1 or d', does: 'Day view', keys: ['1', 'd'], command: 'day' },
  { show: '2 or w', does: 'Week view', keys: ['2', 'w'], command: 'week' },
  { show: '3 or m', does: 'Month view', keys: ['3', 'm'], command: 'month' },
  { show: '4 or x', does: '3-day view', keys: ['4', 'x'], command: '3day' },
  { show: '5 or a', does: 'Schedule view', keys: ['5', 'a'], command: 'schedule' },
  { show: '?', does: 'Show this list', keys: ['?'], command: 'help' },
  // On a focused event (see eventKeys.ts) or inside a dialog:
  { show: 'Arrow keys', does: 'Go to the next event in that direction' },
  { show: 'Enter or e', does: 'Open the focused event' },
  { show: 'Delete or Backspace', does: 'Delete the focused event' },
  { show: 'Alt + arrows', does: 'Move the event by 15 minutes or a day' },
  { show: 'Alt + Shift + ↑ / ↓', does: 'Make the event shorter or longer' },
  { show: 'Ctrl + s', does: 'Save, inside the editor' },
  { show: 'Esc', does: 'Cancel a drag or close a dialog' },
];

type KeyInfo = Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>;

export function commandFor(e: KeyInfo): Command | null {
  const key = e.key.toLowerCase();
  if (e.altKey) return null;
  if (e.ctrlKey || e.metaKey) {
    if (key === 'z') return e.shiftKey ? 'redo' : 'undo';
    return key === 'y' ? 'redo' : null;
  }
  // Letters look at the Shift key itself, so Caps Lock changes nothing.
  // Symbols such as "?" already need Shift on most keyboards.
  const name = e.shiftKey && /^[a-z]$/.test(key) ? `shift+${key}` : key;
  return SHORTCUTS.find((s) => s.keys?.includes(name))?.command ?? null;
}
