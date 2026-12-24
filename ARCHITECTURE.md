# How Hourline works

Plain English, so anyone can follow it.

## The big idea

The app keeps **one list of events**. Everything on screen is worked out from that list:

```
list of events ─► expand()     which boxes fall on the days on screen?
               ─► layoutDay()  how do overlapping boxes share a column?
               ─► draw
```

A change (drag, save, delete) makes a **new list**. The old one is kept for undo, and the new one is saved to the browser.

## Component tree

```
ErrorBoundary
└─ App                 state, URL, shortcuts, saving
   ├─ label strip      "Practice build… Not affiliated with Google"
   ├─ top bar          menu · Today · arrows · title · search · help · view picker
   ├─ sidebar          Create · MiniMonth        (slides in below 1024px)
   ├─ main             one of:
   │  ├─ Grid          day, 3 days, week: header, hour labels, day columns, events
   │  ├─ Month         weeks × 7 days, "+N more"
   │  └─ Schedule      a list, days with events only
   ├─ Create button    (below 1024px)
   ├─ toast            what happened, with Undo
   └─ dialogs          EventEditor · ScopeDialog · SearchDialog · HelpDialog
```

## Routes

| URL | Screen |
|---|---|
| `#/day/2027-01-06` | One day |
| `#/3day/2027-01-06` | Three days, starting there. The default on phones |
| `#/week/2027-01-06` | The week with that day in it. The default on wider screens |
| `#/month/2027-01-06` | The month with that day in it |
| `#/schedule/2027-01-06` | Four weeks as a list |

A bad link falls back to the default view and today.

## What happens when you drag an event

1. `Grid` turns the pointer position into a day and a minute, snapped to 15, and draws a preview.
2. When you let go, `App` checks whether the event repeats. If it does, it asks **This event / This and following / All events**.
3. `editOccurrence()` in `events.ts` returns a new list.
4. `history.ts` keeps the old list for undo.
5. `storage.ts` saves the new list and tells other tabs.
6. The box is drawn in its new place and gets the focus, so the keyboard carries on from there.

## src/lib: the logic, no screen code

| File | What it does |
|---|---|
| `dates.ts` | Days as text (`2027-01-06`) and times as minutes from midnight (9:30 AM = 570). Text dates avoid time-zone surprises. |
| `events.ts` | The data and every change to it. A repeating event is stored **once** with a rule, an optional last day and a list of days to skip. An occurrence changed by hand is stored as its own event that points back to the series. |
| `layout.ts` | Side-by-side placement: group events that overlap, give each the first free column, then widen it to the right while there is room. |
| `history.ts` | Undo and redo, as a stack of earlier lists (at most 100). |
| `storage.ts` | Saves to IndexedDB. The connection stays open, so a change is handed over at once and survives an immediate reload. Checks saved data before using it. Keeps tabs in step with a `BroadcastChannel`. |
| `route.ts` | Reads and writes the URL, and works out which days a view shows. |
| `shortcuts.ts` | The one shortcut table. Key presses and the `?` sheet both use it, so they can't disagree. |
| `eventKeys.ts` | What a key means on a focused event: move, resize, delete, or go to the next event. |
| `search.ts` | Finds titles and picks each event's next occurrence. |
| `sample.ts` | The example week for a first visit. |

`public/sw.js` keeps a copy of the page and its files, so the app opens without a connection. When there is one, the page always comes from the network.

## src/components: what you see

| File | What it does |
|---|---|
| `Grid.tsx` | The time grid and all dragging. Positions are kept in minutes, so scrolling in the middle of a drag never shifts the result. A 4px dead zone tells a click from a drag. On touch, a drag starts after a long press, so a swipe still scrolls. |
| `Month.tsx` | The month, with dragging between days. It measures its own height to decide how many events fit in a day. |
| `Schedule.tsx` | The list view. |
| `MiniMonth.tsx` | The small calendar in the sidebar. |
| `EventEditor.tsx` | The event form, with its checks. Changing the start keeps the length. |
| `ScopeDialog.tsx` | The "This event / This and following / All events" question. |
| `SearchDialog.tsx`, `HelpDialog.tsx` | Search, and the shortcut list. |
| `Modal.tsx` | Wraps the browser's own `<dialog>`, which keeps the focus inside, closes on Esc and puts the focus back. |
| `ErrorBoundary.tsx` | Shows a message instead of a blank page if drawing ever fails. |
| `Icon.tsx` | Small line icons, drawn as SVG. |

## Loading, empty and error states

| State | What you see |
|---|---|
| Loading | Grey placeholder blocks while saved events are read |
| Nothing in this range | A hint to press `c` or use Create |
| No search results | "No events match …" |
| End before start, "every weekday" starting on a weekend, bad date | A message in the form; nothing is saved |
| Event changed in another tab while you edit it | "That event was changed in another tab" |
| Storage blocked or full | A banner; the app keeps working. After a failed save, the next change tries again |
| No connection | The app opens from its saved copy |
| A change that would leave the years 1900 to 2199 | A message; nothing is changed |
| Saved data damaged | A banner; a copy of the old data is kept |

## src/styles.css: the look

Design tokens come first: colours for light and dark, 4px spacing steps, radii, shadows, type sizes and the hour height. Hour lines are one repeating gradient, not 24 elements. Below 1024px the sidebar slides in; below 768px sizes tighten for phones.

## If you want to change…

| Change | Where |
|---|---|
| Hour height or colours | Tokens at the top of `styles.css` |
| A shortcut | `shortcuts.ts` (the help sheet updates by itself) |
| A new repeat rule | `Freq` and `occursOn()` in `events.ts`, the check in `storage.ts`, and the list in `EventEditor.tsx` |
| A new view | `View` and `visibleDays()` in `route.ts`, a component, and a line in `App.tsx` |
