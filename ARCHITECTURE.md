# How Hourline works, file by file

Plain English, so anyone can follow it. Read it top to bottom once and you'll know where everything lives.

## The big idea

The app keeps **one list of events**. Everything on screen is worked out from that list each time it changes:

```
list of events ──► "which boxes fall on the days on screen?" (expand)
               ──► "how do overlapping boxes share a column?" (layout)
               ──► draw the grid
```

When you do something (drag, save, delete), a function makes a **new list**. The old list is kept for undo. The new list is saved to the browser.

## src/lib: the logic, no screen code

| File | What it does |
|---|---|
| `dates.ts` | **Dates as text**, like `2027-01-06` (a "day key"), and **times as minutes** from midnight (9:30 AM = 570). Adding days, finding the Sunday a week starts on, snapping to 15 minutes, labels like "2:30pm". Text dates avoid time-zone surprises. |
| `events.ts` | **The data and every change to it.** An event has a title, day, start, end and colour. A repeating event is stored **once**, with a rule (daily / weekdays / weekly), an optional last day (`until`) and days to skip. `expand()` turns stored events into boxes for the days on screen. `editOccurrence()` and `deleteOccurrence()` handle **This event / This and following / All events**. |
| `layout.ts` | **Side-by-side placement.** Sort the day's events, group the ones that overlap, give each the first free column, then let it widen to the right while the next column is free. |
| `history.ts` | **Undo and redo.** Every change stores the previous list. Undo puts it back. This is why one undo reverts a whole "this and following" edit. |
| `storage.ts` | **Saving.** Writes the list into the browser's IndexedDB and reads it back on load. If the saved data is broken or unreadable, it keeps a copy and starts fresh. A `BroadcastChannel` tells other open tabs to update. |
| `route.ts` | **The address bar.** Reads and writes `#/week/2027-01-06`, and works out which days a view shows. |
| `sample.ts` | **First-run example week**, built around today, so the grid never opens empty. |

## src/components: what you see

| File | What it does |
|---|---|
| `Grid.tsx` | **The calendar grid.** Draws day headers, hour labels, events and the red now-line. Handles all pointer work: drag on empty time to create, drag an event to move it, drag the bottom edge to resize. Also `Alt` + arrows on a focused event. A small 4px "dead zone" tells a click from a drag. |
| `EventEditor.tsx` | **The event form.** Title, date, start, end, repeat, colour. It refuses an end time before the start time and shows why. `Ctrl+S` saves. |
| `ScopeDialog.tsx` | **The "This event / This and following / All events" question** for repeating events. |
| `HelpDialog.tsx` | **The shortcut list** (press `?`). |
| `MiniMonth.tsx` | **The small month calendar** in the sidebar, for jumping to a date. |
| `Modal.tsx` | **Wraps the browser's own `<dialog>`**, which already traps focus, closes on Esc and returns focus. |
| `Icon.tsx` | **Six small icons**, drawn as SVG lines, so no icon library is needed. |

## src/App.tsx: the conductor

It holds the event list (with undo), the current view and date, and which dialog is open. It also:

- **Loads** saved events on start, and **saves** 150 ms after each change.
- **Listens for keys:** `c`, `t`, `j`/`k`, `z`, `d`/`w`/`x`, `?`. It ignores them while you type in a box.
- When a change touches a **repeating** event, it asks the scope question first, then applies the change.

## src/styles.css: the look

- **Design tokens at the top:** colours, spacing (4px steps), corner radii, shadows, font sizes, and the hour height (48px).
- **Layout with CSS Grid:** strip, top bar, sidebar, main.
- **Hour lines** are one repeating gradient, not 24 separate elements.
- **Breakpoints:** below 1024px the sidebar slides in, and below 768px the layout tightens for phones.
- Events too narrow for a time show only the title.

## Tests

- **`tests/`** (Vitest): 34 checks on the logic alone. Dates, overlap layout, repeat rules, all three scopes for edit and delete, and undo.
- **`e2e/`** (Playwright): 10 checks in a real browser at 1440px and 390px. Each one also fails if the page logs any error.

## If you want to change…

| Change | Where |
|---|---|
| The hour height or colours | Tokens at the top of `styles.css` |
| A shortcut | `App.tsx` (the key handler) **and** `HelpDialog.tsx` (the list) |
| A new repeat rule | `Freq` and `occursOn()` in `events.ts`, plus the `<select>` in `EventEditor.tsx` |
