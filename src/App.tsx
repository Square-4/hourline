import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { EditorValues, EventEditor } from './components/EventEditor';
import { Draft, Grid } from './components/Grid';
import { HelpDialog } from './components/HelpDialog';
import { Icon } from './components/Icon';
import { MiniMonth } from './components/MiniMonth';
import { ScopeDialog } from './components/ScopeDialog';
import { formatRangeShort, formatRangeTitle, MINUTES_IN_DAY, nowMinutes, today } from './lib/dates';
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
import { parseRoute, Route, routeHash, step, View, VIEW_LABEL, VIEWS, visibleDays } from './lib/route';
import { sampleEvents } from './lib/sample';
import { announce, load, LoadStatus, onRemoteChange, save } from './lib/storage';

type Editing = { kind: 'new'; draft: Draft } | { kind: 'edit'; occ: Occurrence };
type Asking = { action: 'edit' | 'delete'; occ: Occurrence; patch?: Patch; allowThis: boolean };

const KEY_TO_VIEW: Record<string, View> = { '1': 'day', d: 'day', '2': 'week', w: 'week', '3': '3day', x: '3day' };

export default function App() {
  const [hist, dispatch] = useReducer(historyReducer, { events: [], past: [], future: [] });
  const [status, setStatus] = useState<LoadStatus | 'loading'>('loading');
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  const [editing, setEditing] = useState<Editing | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [help, setHelp] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [now, setNow] = useState(nowMinutes);
  const focused = useRef<Occurrence | null>(null);
  // The list last read from or written to storage; never saved again.
  const stored = useRef<CalEvent[] | null>(null);

  const { events } = hist;
  const days = useMemo(() => visibleDays(route), [route]);
  const occurrences = useMemo(() => expand(events, days[0], days[days.length - 1]), [events, days]);

  // ---- load, save, sync -------------------------------------------------
  useEffect(() => {
    load().then(({ events: saved, status: s }) => {
      stored.current = saved;
      dispatch({ type: 'replace', events: saved ?? sampleEvents() });
      setStatus(s);
    });
    return onRemoteChange((list) => {
      stored.current = list;
      dispatch({ type: 'replace', events: list });
    });
  }, []);

  useEffect(() => {
    if (status === 'loading' || status === 'unavailable' || events === stored.current) return;
    const t = setTimeout(() => {
      stored.current = events;
      save(events)
        .then(() => announce(events))
        .catch(() => setStatus('unavailable'));
    }, 150);
    return () => clearTimeout(t);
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
  const change = (next: CalEvent[], label: string) => {
    dispatch({ type: 'change', events: next, label });
    setToast(label);
  };

  const applyEdit = (occ: Occurrence, patch: Patch, scope: Scope) =>
    change(editOccurrence(events, occ, patch, scope), 'Event saved');
  const applyDelete = (occ: Occurrence, scope: Scope) => change(deleteOccurrence(events, occ, scope), 'Event deleted');

  const requestEdit = (occ: Occurrence, patch: Patch) => {
    if (occ.seriesId) setAsking({ action: 'edit', occ, patch, allowThis: patch.repeat === undefined });
    else applyEdit(occ, patch, 'this');
  };
  const requestDelete = (occ: Occurrence) => {
    if (occ.seriesId) setAsking({ action: 'delete', occ, allowThis: true });
    else applyDelete(occ, 'this');
  };

  const createAt = (draft: Draft) => setEditing({ kind: 'new', draft });
  const createNow = () => {
    const base = days.includes(today()) ? today() : days[0];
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
      change(addEvent(events, ev), 'Event created');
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
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandler.current = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (editing || asking || help) return;
    if (t.closest('input, select, textarea, [contenteditable]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === '?') setHelp(true);
    else if (k === 'c') createNow();
    else if (k === 't') go((r) => ({ ...r, date: today() }));
    else if (k === 'j' || k === 'n') go((r) => step(r, 1));
    else if (k === 'k' || k === 'p') go((r) => step(r, -1));
    else if (k in KEY_TO_VIEW) go((r) => ({ ...r, view: KEY_TO_VIEW[k] }));
    else if (k === 'z') dispatch({ type: 'undo' });
    else if (k === 'Z') dispatch({ type: 'redo' });
    else if (k === 'e' && focused.current) setEditing({ kind: 'edit', occ: focused.current });
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyHandler.current(e);
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast, hist.past.length]);

  const title = formatRangeTitle(days[0], days[days.length - 1]);

  return (
    <div className={`app${menuOpen ? ' menu-open' : ''}`}>
      <p className="label-strip">Practice build for the haX.baby Clone Hackathon. Not affiliated with Google.</p>
      <header className="topbar">
        <button className="icon-btn" onClick={() => setMenuOpen((o) => !o)} aria-label="Main menu" aria-expanded={menuOpen}>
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
          <button className="icon-btn" onClick={() => go((r) => step(r, -1))} aria-label={`Previous ${VIEW_LABEL[route.view].toLowerCase()}`}>
            <Icon name="left" />
          </button>
          <button className="icon-btn" onClick={() => go((r) => step(r, 1))} aria-label={`Next ${VIEW_LABEL[route.view].toLowerCase()}`}>
            <Icon name="right" />
          </button>
        </span>
        <h1 className="range-title" aria-live="polite">
          <span className="hide-narrow">{title}</span>
          <span className="show-narrow">
            {formatRangeShort(days[0], days[days.length - 1])}
          </span>
        </h1>
        <span className="spacer" />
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
        <MiniMonth selected={route.date} shown={days} onPick={(d) => go({ ...route, date: d })} />
        <button className="btn btn-link show-narrow" onClick={() => setHelp(true)}>
          Keyboard shortcuts
        </button>
        <p className="sidebar-note">
          A clean-room practice rebuild of a week-view calendar. Everything stays in this browser.
        </p>
      </aside>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}

      <main className="main">
        {(status === 'unavailable' || status === 'reset') && (
          <p className="notice" role="status">
            {status === 'unavailable'
              ? 'This browser is blocking storage, so changes will be lost when you close the tab.'
              : 'Saved events could not be read, so Hourline started fresh. A copy of the old data was kept.'}
          </p>
        )}
        {status === 'loading' ? (
          <div className="loading" aria-busy="true" aria-label="Loading">
            <span />
            <span />
            <span />
          </div>
        ) : (
          <Grid
            days={days}
            occurrences={occurrences}
            draft={editing?.kind === 'new' ? editing.draft : null}
            now={now}
            onOpen={(occ) => setEditing({ kind: 'edit', occ })}
            onCreate={createAt}
            onMove={requestEdit}
            onDelete={requestDelete}
            onFocusEvent={(o) => (focused.current = o)}
            onPickDay={(d) => go({ view: 'day', date: d })}
          />
        )}
        {status !== 'loading' && occurrences.length === 0 && (
          <p className="empty" role="status">
            Nothing planned here. Click or drag on the grid, or press <kbd>c</kbd>, to add an event.
          </p>
        )}
      </main>

      <button className="fab" onClick={createNow} aria-label="Create event">
        <Icon name="plus" size={28} />
      </button>

      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          {hist.past.length > 0 && (
            <button
              className="btn btn-link"
              onClick={() => {
                dispatch({ type: 'undo' });
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
          <button className="icon-btn small" onClick={() => setToast(null)} aria-label="Dismiss">
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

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
            else applyDelete(a.occ, scope);
          }}
        />
      )}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
    </div>
  );
}
