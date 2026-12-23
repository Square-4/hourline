# Hourline

A clean-room practice rebuild of a week-view calendar, made before the haX.baby **Clone Hackathon** (Round 1, Dec 2026). The reference I studied is Google Calendar on the web.

**This is a practice build. It is not affiliated with Google**, uses its own name, logo and colours, and contains no code, styles, images or fonts taken from Google. It says so on every screen.

Live page: https://square-4.github.io/hourline/

## What it does

- **Week, 3-day and day views** on a 24-hour grid. It opens scrolled to 7 AM, and a red line marks the current time.
- **Overlapping events sit side by side**, and an event widens into free columns to its right.
- **Create** by clicking empty time (1 hour), dragging across empty time (any length, snapped to 15 minutes), pressing `c`, or using the Create button.
- **Move** an event by dragging it, also to another day. **Resize** it by dragging its bottom edge. From the keyboard, `Alt` + arrows move it and `Alt` + `Shift` + ↑/↓ resize it.
- **Repeating events:** daily, every weekday, or weekly. Changing or deleting one occurrence asks **This event / This and following events / All events**.
- **Undo and redo** with `z` / `Shift`+`z`. One undo reverts one action, even when that action changed several records (a "this and following" edit).
- **Saved in the browser** (IndexedDB). Other open tabs update straight away. If storage is blocked, the app keeps working and says changes won't be kept.
- **The URL holds the view and date** (`#/week/2027-01-06`), so reload, back and shared links land on the same screen.
- **Phones:** below 768px it opens in 3-day view, the sidebar becomes a slide-over, and a floating + button creates events. Tap to create, tap to open.
- **Keyboard shortcuts** follow the reference app's own list where it has one. Press `?` in the app to see them all.

| Keys | Does |
|---|---|
| `c` | Create an event |
| `e` / `Enter` | Open the focused event |
| `Delete` / `Backspace` | Delete the focused event |
| `z` / `Shift`+`z` | Undo / redo |
| `t` | Today |
| `j` or `n` / `k` or `p` | Next / previous range |
| `1` `d` · `2` `w` · `3` `x` | Day · week · 3-day view |
| `Ctrl`+`s` | Save inside the editor |
| `Esc` | Close a dialog |

## The hardest part

Moving one occurrence of a weekly event "from next week on". For example, a Sunday mock test that moves to Saturday from the 17th:

1. The old series is ended the day before (an `until` date). Skipped days and moved single occurrences after that point are handed to a new series.
2. A new series starts on the moved day, with the same rule.
3. The whole change is one undo step.

`tests/events.test.ts` checks this with fixed dates. `e2e/desktop.spec.ts` does it in a real browser: drag, choose "This and following events", check the earlier and later weeks, undo, redo, reload.

## Run it

Node 20 or newer.

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # 34 unit tests (Vitest)
npm run test:e2e     # 9 browser tests (Playwright; uses installed Edge locally)
npm run build        # production build in dist/
```

## How it's built

- **Stack:** React 18 + TypeScript + Vite, with plain CSS and custom properties. **React is the only runtime library**: dates, storage, undo and icons are small modules in `src/lib` and `src/components`.
- **Size:** production JavaScript is about 56 KB gzipped, CSS about 3.5 KB.
- **Accessibility:**
  - Every event is a real button with a full spoken label.
  - Dialogs use the native `<dialog>`, which traps focus, closes on `Esc` and returns focus.
  - Focus rings show for keyboard users.
  - Event colours have at least 4.5:1 contrast with white text.
  - `prefers-reduced-motion` turns animation off.

[ARCHITECTURE.md](ARCHITECTURE.md) explains each file in plain English.

## Not built (yet)

- Month and schedule views
- All-day events
- Search
- Time zones: times are local wall-clock times
- Events that cross midnight
- Dark mode
- Dragging on touch screens: on phones you tap and use the editor instead

## How this was made, and AI use

I'm entering the Clone Hackathon solo. I chose the reference app and what to build. **Claude Code (Anthropic)**, my coding assistant, wrote most of the code and the tests from my instructions. [ARCHITECTURE.md](ARCHITECTURE.md) is there so I (and you) can follow every part.

Nothing was copied from Google: no scraping, no copied CSS or JS, no Google images or fonts. Layout and behaviour were rebuilt from the public product and Google's own help page on keyboard shortcuts.

## Licence

MIT
