# Hourline

A calendar rebuilt from scratch, with Google Calendar on the web as the reference. It is a clean-room **practice build for the haX.baby Clone Hackathon** (Round 1, December 2026).

**Live:** https://square-4.github.io/hourline/ (no sign-in, everything stays in your browser)

> **Not affiliated with Google.** Hourline has its own name, logo and colours, and contains no code, styles, images or fonts taken from Google. Every screen says so.

![A weekly event is dragged from Sunday to Saturday for this and following weeks, then one undo brings it back](docs/demo.gif)

| Week | Month | Phone, 3 days | Dark |
|---|---|---|---|
| ![Week view with overlapping events](docs/week-1440.png) | ![Month view](docs/month-1440.png) | ![Three days at 390px](docs/phone-390.png) | ![Week view, dark](docs/week-dark.png) |

## Try it in one minute

1. Press `j` for next week. Drag the red **Mock test** from Sunday to Saturday and choose **This and following events**.
2. Press `k`: this week still has it on Sunday. Press `j` a few times: every later week has moved.
3. Press `z`: one undo reverts the whole thing.
4. Click any event, press `Esc`, then hold `Alt` and use the arrow keys to move it without a mouse.
5. Open a second tab and change something. The first tab follows.
6. Press `?` for every shortcut.

## What it does

- **Five views:** day, week, 3 days, month and a schedule list. The view and date live in the URL (`#/week/2027-01-06`), so reload, Back and shared links work.
- **Time grid:** overlapping events share the width and spread into free space. It opens in the morning, and a red line marks the current time.
- **Create, move, resize** by mouse, by touch (press and hold) or by keyboard, in 15-minute steps. In month view, drag an event to another day. Dragging to an edge scrolls the grid. `Esc` cancels a drag.
- **Repeating events:** daily, every weekday or weekly, with "This event / This and following events / All events" for every edit and delete.
- **Undo and redo** for every change. One undo reverts one action, however many records it touched.
- **Search** (`/`) finds the next occurrence of an event and jumps to it.
- **Saving:** every change goes to IndexedDB at once, and other open tabs update. If storage is blocked, the app says so and keeps working. If saved data is damaged, it keeps a copy and starts fresh.
- **Offline:** after the first visit it opens without a connection.
- **Light and dark** follow the system setting. Layouts work from 1440px down to 390px.

## The hardest part

Moving one occurrence of a weekly event "from next week on":

1. The old series ends the day before.
2. A new series starts on the new day. Skipped days, and occurrences that were moved by hand, go with it.
3. Only the fields that really changed are passed on. If one occurrence was moved to 10 AM and you rename "all events", the others keep their own time.

All of it is one undo step. [`tests/random.test.ts`](tests/random.test.ts) makes 2,000 random edits and deletes and checks after each one that the edited box is exactly where it was put, that nothing else changed, and that the old list is untouched.

## Run it

Node 20 or newer.

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # 55 unit tests (Vitest)
npm run test:e2e     # 69 browser tests (Playwright; uses the installed Edge locally)
npm run build        # production build in dist/
```

GitHub Actions runs all tests on every push and publishes the site only if they pass.

## How it's built

React 18, TypeScript, Vite and plain CSS with custom properties. **React is the only runtime library**; dates, storage, undo, search and icons are small modules in `src/`. The JavaScript is about 61 KB gzipped.

[ARCHITECTURE.md](ARCHITECTURE.md) has the component tree, the data flow and a plain-English note on every file.

## Tests

- **Logic:** dates, overlap layout, repeat rules, all three edit scopes, undo, search, shortcuts and saved-data checks, plus the random edits above.
- **Random use:** 750 random key presses, clicks and drags in the browser, then a check that a reload shows exactly the same calendar.
- **Browser:** drag, resize, touch, keyboard-only use, two tabs, blocked, full and damaged storage, no connection, 2,000 events, midnight, bad links, and 390px with no sideways scroll. Every browser test also fails if the page logs an error.
- **Accessibility:** axe finds no WCAG 2.2 A or AA problems in four views and three dialogs, in light and dark. Automated checks catch only part of what can be wrong, and it has not been tested with a screen reader.

## Known limits

- No all-day or multi-day events. An event stays inside one day.
- No time zones: times are local clock times.
- Repeats are daily, weekdays or weekly, without an end date you can pick.
- In month view, events can be dragged with the mouse or moved with the keyboard, but not by touch.

## AI use

Solo entry. I choose the reference app, scope, UX priorities, and what gets fixed, review the live build on my computer and phone, and read the architecture guide so I can explain how it works. Claude Code (Anthropic) acts as my coding assistant: it  tests, and documents from my instructions, including this proposal and the projects above. There are no templates or UI kits, and the README explains how AI was used.
Nothing was copied from Google. Layout and behaviour were rebuilt from the public product and Google's own help page on keyboard shortcuts.

## Licence

MIT
