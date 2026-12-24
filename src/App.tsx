import { KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { EditorValues, EventEditor } from './components/EventEditor';
import { Draft, Grid } from './components/Grid';
import { HelpDialog } from './components/HelpDialog';
import { Icon } from './components/Icon';
import { MiniMonth } from './components/MiniMonth';
import { Month } from './components/Month';
import { Schedule } from './components/Schedule';
import { ScopeDialog } from './components/ScopeDialog';
import { SearchDialog } from './components/SearchDialog';
import { formatMonth, formatRangeShort, formatRangeTitle, MINUTES_IN_DAY, nowMinutes, today } from './lib/dates';
import { eventKeyAction, inOrder } from './lib/eventKeys';
import {
  addEvent,
  CalEvent,
  deleteOccurrence,
  editOccurrence,
  expand,
  newId,
  Occurrence,
  Patch,
  Scope,
} from './lib/events';
import { historyReducer } from './lib/history';
import { parseRoute, RANGE_NAME, Route, routeHash, step, View, VIEW_LABEL, VIEWS, visibleDays } from './lib/route';
import { sampleEvents } from './lib/sample';
import { Command, commandFor } from './lib/shortcuts';
import { announce, isEvent, load, LoadStatus, onRemoteChange, save } from './lib/storage';

type Editing = { kind: 'new'; draft: Draft } | { kind: 'edit'; occ: Occurrence };
type Asking = { action: 'edit' | 'delete'; occ: Occurrence; patch?: Patch; allowThis: boolean; byKey?: boolean };

/** Which box to focus after the next draw. */
type FocusTarget = { key: string } | Pick<Occurrence, 'title' | 'day' | 'start' | 'end'>;

export default function App() {
  const [hist, dispatch] = useReducer(historyReducer, { events: [], past: [], future: [] });
  const [status, setStatus] = useState<LoadStatus | 'loading' | 'unsaved'>('loading');
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  const [editing, setEditing] = useState<Editing | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [help, setHelp] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false); // the slide-in sidebar on narrow screens
  const [sideHidden, setSideHidden] = useState(false); // the fixed one on wide screens
  const wide = useMedia('(min-width: 1024px)');
  const [searching, setSearching] = useState(false);
  const [toast, setToast] = useState<{ text: string; undo: boolean } | null>(null);
  const [now, setNow] = useState(nowMinutes);
  const focusNext = useRef<FocusTarget | null>(null);
  // The list last read from or written to storage; never saved again.
  const stored = useRef<CalEvent[] | null>(null);

  const { events } = hist;
  const days = useMemo(() => visibleDays(route), [route]);
  const occurrences = useMemo(() => expand(events, days[0], days[days.length - 1]), [events, days]);

  // ---- load, save, sync -------------------------------------------------
  useEffect(() => {
    const read = () =>
      load().then(({ events: saved, status: s }) => {
        stored.current = saved;
        dispatch({ type: 'replace', events: saved ?? sampleEvents() });
        setStatus(s);
      });
    read();
    // A page brought back by the Back button missed what other tabs did.
    const onShow = (e: PageTransitionEvent) => e.persisted && read();
    addEventListener('pageshow', onShow);
    const stop = onRemoteChange((list) => {
      stored.current = list;
      dispatch({ type: 'replace', events: list });
    });
    return () => {
      removeEventListener('pageshow', onShow);
      stop();
    };
  }, []);

  useEffect(() => {
    if (status === 'loading' || status === 'unavailable' || events === stored.current) return;
    stored.current = events;
    save(events)
      .then(() => {
        announce(events);
        setStatus((s) => (s === 'unsaved' ? 'ok' : s));
      })
      .catch(() => setStatus('unsaved')); // the next change tries again
  }, [events, status]);

  // ---- route <-> URL ----------------------------------------------------
  // routeRef always holds the latest route, so two quick presses of j move
  // two ranges even before React has re-rendered or the hashchange arrived.
  const routeRef = useRef(route);
  useEffect(() => {
    const onHash = () => {
      routeRef.current = parseRoute(location.hash);
      setRoute(routeRef.current);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if (location.hash !== routeHash(route)) history.replaceState(null, '', routeHash(route));
  }, [route]);
  const go = useCallback((next: Route | ((current: Route) => Route)) => {
    const r = typeof next === 'function' ? next(routeRef.current) : next;
    routeRef.current = r;
    setRoute(r);
    location.hash = routeHash(r);
    setMenuOpen(false);
  }, []);

  // ---- clock ------------------------------------------------------------
  useEffect(() => {
    const t = setInterval(() => setNow(nowMinutes()), 30_000);
    return () => clearInterval(t);
  }, []);

  // ---- changes ----------------------------------------------------------
  const say = (text: string, undo = false) => setToast({ text, undo });

  /** Show the day a box moved to, and put the focus on it. */
  const follow = (to: FocusTarget & { day: string }) => {
    focusNext.current = to;
    if (!days.includes(to.day)) go((r) => ({ ...r, date: to.day }));
  };

  const change = (next: CalEvent[], label: string): boolean => {
    // Never keep something that could not be read back after a reload.
    if (!next.every(isEvent)) {
      say('Hourline only covers the years 1900 to 2199. Nothing was changed.');
      return false;
    }
    dispatch({ type: 'change', events: next, label });
    say(label, true);
    return true;
  };
  const undo = () => {
    dispatch({ type: 'undo' });
    say(hist.past.length ? 'Undone' : 'Nothing to undo');
  };
  const redo = () => {
    dispatch({ type: 'redo' });
    say(hist.future.length ? 'Redone' : 'Nothing to redo');
  };

  /** False if another tab deleted the event while a dialog was open here. */
  const stillThere = (occ: Occurrence) => {
    const found = expand(events, occ.day, occ.day).some((o) => o.key === occ.key);
    if (!found) say('That event was changed in another tab. Nothing was saved.');
    return found;
  };

  const applyEdit = (occ: Occurrence, patch: Patch, scope: Scope, label = 'Event saved') => {
    if (!stillThere(occ)) return;
    if (change(editOccurrence(events, occ, patch, scope), label))
      follow({ title: occ.title, day: occ.day, start: occ.start, end: occ.end, ...definedOnly(patch) });
  };
  const applyDelete = (occ: Occurrence, scope: Scope, byKey = false) => {
    if (!stillThere(occ)) return;
    const next = deleteOccurrence(events, occ, scope);
    if (!change(next, 'Event deleted') || !byKey) return;
    // Keyboard users carry on from the event that came after.
    const left = inOrder(expand(next, days[0], days[days.length - 1]));
    const after = left.find((o) => o.day > occ.day || (o.day === occ.day && o.start >= occ.start)) ?? left[left.length - 1];
    if (after) focusNext.current = { key: after.key };
  };

  const requestEdit = (occ: Occurrence, patch: Patch) => {
    const freq = events.find((e) => e.id === occ.seriesId)?.repeat?.freq;
    if (!freq) applyEdit(occ, patch, 'this');
    else if (freq !== 'weekly' && patch.repeat === undefined && patch.day && patch.day !== occ.day) {
      // It already happens every day, so a new day can only mean this one box.
      applyEdit(occ, patch, 'this', 'Moved this event only');
    } else setAsking({ action: 'edit', occ, patch, allowThis: patch.repeat === undefined });
  };
  const requestDelete = (occ: Occurrence, byKey = false) => {
    if (occ.seriesId) setAsking({ action: 'delete', occ, allowThis: true, byKey });
    else applyDelete(occ, 'this', byKey);
  };

  const createAt = (draft: Draft) => setEditing({ kind: 'new', draft });
  const createNow = () => {
    const base = days.includes(today()) ? today() : route.view === 'month' ? route.date : days[0];
    const start = Math.min(Math.ceil((nowMinutes() + 1) / 60) * 60, MINUTES_IN_DAY - 60);
    createAt({ day: base, start, end: start + 60 });
  };

  const saveEditor = (v: EditorValues) => {
    const e = editing!;
    setEditing(null);
    if (e.kind === 'new') {
      const ev: CalEvent = {
        id: newId(),
        title: v.title,
        day: v.day,
        start: v.start,
        end: v.end,
        color: v.color,
        repeat: v.repeat === 'none' ? undefined : { freq: v.repeat, skip: [] },
      };
      if (change(addEvent(events, ev), 'Event created')) follow(ev);
      return;
    }
    const { occ } = e;
    const series = occ.seriesId ? events.find((x) => x.id === occ.seriesId) : undefined;
    const oldFreq = series?.repeat?.freq ?? 'none';
    const patch: Patch = { title: v.title, day: v.day, start: v.start, end: v.end, color: v.color };
    if (v.repeat !== oldFreq) patch.repeat = v.repeat === 'none' ? null : { freq: v.repeat, until: series?.repeat?.until };
    requestEdit(occ, patch);
  };

  const editorInitial = (e: Editing): EditorValues => {
    if (e.kind === 'new') return { title: '', ...e.draft, color: 'teal', repeat: 'none' };
    const series = e.occ.seriesId ? events.find((x) => x.id === e.occ.seriesId) : undefined;
    return {
      title: e.occ.title,
      day: e.occ.day,
      start: e.occ.start,
      end: e.occ.end,
      color: e.occ.color,
      repeat: series?.repeat?.freq ?? 'none',
    };
  };

  // ---- keyboard ---------------------------------------------------------
  const run: Record<Command, () => void> = {
    create: createNow,
    search: () => setSearching(true),
    help: () => setHelp(true),
    undo,
    redo,
    today: () => go((r) => ({ ...r, date: today() })),
    next: () => go((r) => step(r, 1)),
    previous: () => go((r) => step(r, -1)),
    day: () => setView('day'),
    week: () => setView('week'),
    month: () => setView('month'),
    '3day': () => setView('3day'),
    schedule: () => setView('schedule'),
  };
  const setView = (view: View) => go((r) => ({ ...r, view }));

  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandler.current = (e: KeyboardEvent) => {
    if (e.defaultPrevented || editing || asking || help || searching) return;
    if (e.key === 'Escape' && menuOpen) return setMenuOpen(false);
    // The view picker is the only field outside a dialog. It stays focused
    // after a choice, so its keys must still run the shortcuts.
    const command = commandFor(e);
    if (!command) return;
    e.preventDefault();
    run[command]();
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyHandler.current(e);
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, []);

  /** Keys on a focused event, the same in every view. */
  const onEventKey = (e: ReactKeyboardEvent, occ: Occurrence) => {
    const action = eventKeyAction(e, occ, occurrences.filter((o) => boxFor(o.key))); // only those drawn
    if (!action) {
      if (e.altKey && e.key.startsWith('Arrow')) e.preventDefault(); // not "browser back"
      return;
    }
    e.preventDefault();
    if (action.type === 'delete') requestDelete(occ, true);
    else if (action.type === 'open') setEditing({ kind: 'edit', occ });
    else if (action.type === 'change') requestEdit(occ, action.patch);
    else focusBox(action.key);
  };

  // Moving an event to another day draws a new box, so the focus is put back
  // on it here; otherwise a keyboard user would start again at the page top.
  useEffect(() => {
    const to = focusNext.current;
    if (!to || editing || asking || searching) return;
    const box =
      'key' in to
        ? occurrences.find((o) => o.key === to.key)
        : occurrences.find((o) => o.day === to.day && o.start === to.start && o.end === to.end && o.title === to.title);
    focusNext.current = null;
    if (box && !focusBox(box.key))
      // In month view it can be behind that day's "+N more".
      document.querySelector<HTMLElement>(`[data-day="${box.day}"] .more`)?.focus();
  });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const month = route.date.slice(0, 7);
  const [from, to] = route.view === 'month' ? [`${month}-01`, `${month}-01`] : [days[0], days[days.length - 1]];

  return (
    <div className={`app${!wide && menuOpen ? ' menu-open' : ''}${wide && sideHidden ? ' side-hidden' : ''}`}>
      <p className="label-strip">Practice build for the haX.baby Clone Hackathon. Not affiliated with Google.</p>
      <header className="topbar">
        <button
          className="icon-btn"
          onClick={() => (wide ? setSideHidden((h) => !h) : setMenuOpen((o) => !o))}
          aria-label="Main menu"
          aria-expanded={wide ? !sideHidden : menuOpen}
        >
          <Icon name="menu" />
        </button>
        <span className="brand">
          <span className="brand-mark" aria-hidden="true" />
          Hourline
        </span>
        <button className="btn btn-outline" onClick={() => go((r) => ({ ...r, date: today() }))}>
          Today
        </button>
        <span className="nav-arrows">
          <button className="icon-btn" onClick={() => go((r) => step(r, -1))} aria-label={`Previous ${RANGE_NAME[route.view]}`}>
            <Icon name="left" />
          </button>
          <button className="icon-btn" onClick={() => go((r) => step(r, 1))} aria-label={`Next ${RANGE_NAME[route.view]}`}>
            <Icon name="right" />
          </button>
        </span>
        <h1 className="range-title" aria-live="polite">
          <span className="hide-narrow">{route.view === 'month' ? formatMonth(from) : formatRangeTitle(from, to)}</span>
          <span className="show-narrow">{formatRangeShort(from, to)}</span>
        </h1>
        <span className="spacer" />
        <button className="icon-btn" onClick={() => setSearching(true)} aria-label="Search">
          <Icon name="search" />
        </button>
        <button className="icon-btn hide-narrow" onClick={() => setHelp(true)} aria-label="Keyboard shortcuts">
          <Icon name="help" />
        </button>
        <label className="view-pick">
          <span className="visually-hidden">View</span>
          <select value={route.view} onChange={(e) => go({ ...route, view: e.target.value as View })}>
            {VIEWS.map((v) => (
              <option key={v} value={v}>
                {VIEW_LABEL[v]}
              </option>
            ))}
          </select>
        </label>
      </header>

      <aside className="sidebar" aria-label="Calendar navigation">
        <button className="create-btn" onClick={createNow}>
          <Icon name="plus" size={24} />
          Create
        </button>
        <MiniMonth selected={route.date} shown={route.view === 'month' ? [] : days} onPick={(d) => go({ ...route, date: d })} />
        <button className="btn btn-link show-narrow" onClick={() => setHelp(true)}>
          Keyboard shortcuts
        </button>
        <p className="sidebar-note">
          A clean-room practice rebuild of a calendar. Everything stays in this browser.
        </p>
      </aside>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}

      <main className="main">
        {(status === 'unavailable' || status === 'unsaved' || status === 'reset') && (
          <p className="notice" role="status">
            {status !== 'reset'
              ? 'This browser is blocking storage or has run out of space, so changes will be lost when you close the tab.'
              : 'Saved events could not be read, so Hourline started fresh. A copy of the old data was kept.'}
          </p>
        )}
        {status === 'loading' ? (
          <div className="loading" aria-busy="true" aria-label="Loading">
            <span />
            <span />
            <span />
          </div>
        ) : route.view === 'month' ? (
          <Month
            days={days}
            month={month}
            occurrences={occurrences}
            onOpen={(occ) => setEditing({ kind: 'edit', occ })}
            onCreate={createAt}
            onMove={requestEdit}
            onEventKey={onEventKey}
            onPickDay={(d) => go({ view: 'day', date: d })}
          />
        ) : route.view === 'schedule' ? (
          <Schedule days={days} occurrences={occurrences} onOpen={(occ) => setEditing({ kind: 'edit', occ })} onEventKey={onEventKey} />
        ) : (
          <Grid
            days={days}
            occurrences={occurrences}
            draft={editing?.kind === 'new' ? editing.draft : null}
            now={now}
            onOpen={(occ) => setEditing({ kind: 'edit', occ })}
            onCreate={createAt}
            onMove={requestEdit}
            onEventKey={onEventKey}
            onPickDay={(d) => go({ view: 'day', date: d })}
          />
        )}
        {status !== 'loading' && occurrences.length === 0 && (
          <p className="empty" role="status">
            Nothing planned here. Press <kbd>c</kbd> or use Create to add an event.
          </p>
        )}
      </main>

      <button className="fab" onClick={createNow} aria-label="Create event">
        <Icon name="plus" size={28} />
      </button>

      {/* Always in the page, so screen readers announce what appears in it. */}
      <div className="toast-area" role="status">
        {toast && (
          <div className="toast">
            <span>{toast.text}</span>
            {toast.undo && hist.past.length > 0 && (
              <button className="btn btn-link" onClick={undo}>
                Undo
              </button>
            )}
            <button className="icon-btn small" onClick={() => setToast(null)} aria-label="Dismiss">
              <Icon name="close" size={16} />
            </button>
          </div>
        )}
      </div>

      {editing && (
        <EventEditor
          heading={editing.kind === 'new' ? 'New event' : 'Edit event'}
          initial={editorInitial(editing)}
          canDelete={editing.kind === 'edit'}
          onClose={() => setEditing(null)}
          onSave={saveEditor}
          onDelete={() => {
            const occ = (editing as { occ: Occurrence }).occ;
            setEditing(null);
            requestDelete(occ);
          }}
        />
      )}
      {asking && (
        <ScopeDialog
          action={asking.action}
          allowThis={asking.allowThis}
          onClose={() => setAsking(null)}
          onChoose={(scope) => {
            const a = asking;
            setAsking(null);
            if (a.action === 'edit') applyEdit(a.occ, a.patch!, scope);
            else applyDelete(a.occ, scope, a.byKey);
          }}
        />
      )}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
      {searching && (
        <SearchDialog
          events={events}
          onClose={() => setSearching(false)}
          onPick={(occ) => {
            setSearching(false);
            focusNext.current = { key: occ.key };
            if (!days.includes(occ.day)) go((r) => ({ ...r, date: occ.day }));
          }}
        />
      )}
    </div>
  );
}

const boxFor = (key: string) => document.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);

function focusBox(key: string): boolean {
  const box = boxFor(key);
  box?.focus();
  return !!box;
}

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const list = matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

const definedOnly = (p: Patch) =>
  Object.fromEntries(Object.entries({ title: p.title, day: p.day, start: p.start, end: p.end }).filter(([, v]) => v !== undefined));
