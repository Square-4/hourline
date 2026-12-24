import { KeyboardEvent, MouseEvent, PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  clamp,
  formatHourLabel,
  formatLongDate,
  formatMonth,
  formatTime,
  formatWeekday,
  MINUTES_IN_DAY,
  parseDay,
  snap,
  SNAP,
  today,
} from '../lib/dates';
import { eventLabel, Occurrence, Patch } from '../lib/events';
import { drawnSpan, layoutDay } from '../lib/layout';

export interface Draft {
  day: string;
  start: number;
  end: number;
}

interface Props {
  days: string[];
  occurrences: Occurrence[];
  draft: Draft | null;
  now: number;
  onOpen: (occ: Occurrence) => void;
  onCreate: (draft: Draft) => void;
  onMove: (occ: Occurrence, patch: Patch) => void;
  onEventKey: (e: KeyboardEvent, occ: Occurrence) => void;
  onPickDay: (day: string) => void;
}

// Positions are kept in minutes, not pixels, so scrolling during a drag
// (with the wheel or at the edge) never shifts the result.
type Gesture =
  | { kind: 'create'; day: string; from: number; moved: boolean }
  | { kind: 'move' | 'resize'; occ: Occurrence; from: number; moved: boolean };

interface Preview extends Draft {
  key: string;
  title: string;
  color: string;
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const DRAG_THRESHOLD = 4;
const LONG_PRESS = 350;
/** Scroll when the pointer is this close to the top or bottom edge. */
const EDGE = 36;

export function Grid(props: Props) {
  const { days, occurrences, draft, now } = props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointer = useRef({ x: 0, y: 0, startX: 0, startY: 0 });
  const press = useRef<{ timer: number; end: () => void } | null>(null);
  const suppressClick = useRef(false);
  const [preview, showPreview] = useState<Preview | null>(null);
  const [createPreview, showCreatePreview] = useState<Draft | null>(null);
  // The latest previews, readable at once when the pointer goes up.
  const latest = useRef<{ move: Preview | null; create: Draft | null }>({ move: null, create: null });
  const setPreview = (v: Preview | null) => showPreview((latest.current.move = v));
  const setCreatePreview = (v: Draft | null) => showCreatePreview((latest.current.create = v));
  const todayKey = today();

  // Open at 7 AM, or up to two hours earlier if something starts then. The
  // small offset keeps the first hour label whole.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const first = Math.min(...occurrences.map((o) => o.start), 7 * 60);
    if (el) el.scrollTop = (el.scrollHeight / 24) * clamp(Math.floor(first / 60), 5, 7) - 12;
  }, []);

  const byDay = useMemo(() => {
    const map = new Map<string, Occurrence[]>();
    for (const d of days) map.set(d, []);
    for (const o of occurrences) map.get(o.day)?.push(o);
    return map;
  }, [days, occurrences]);

  /** Minute of the day and column under the pointer. */
  const locate = (clientX: number, clientY: number) => {
    const rect = bodyRef.current!.getBoundingClientRect();
    const minute = ((clientY - rect.top) / rect.height) * MINUTES_IN_DAY;
    const col = clamp(Math.floor(((clientX - rect.left) / rect.width) * days.length), 0, days.length - 1);
    return { minute: clamp(minute, 0, MINUTES_IN_DAY), day: days[col], col };
  };

  const begin = (e: PointerEvent<HTMLElement>, g: Gesture) => {
    pointer.current = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY };
    gesture.current = g;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onColumnPointerDown = (e: PointerEvent<HTMLDivElement>, day: string) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target !== e.currentTarget) return;
    const from = Math.min(Math.floor(locate(e.clientX, e.clientY).minute / SNAP) * SNAP, MINUTES_IN_DAY - SNAP);
    begin(e, { kind: 'create', day, from, moved: false });
  };

  const onEventPointerDown = (e: PointerEvent<HTMLElement>, occ: Occurrence, kind: 'move' | 'resize') => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const g: Gesture = { kind, occ, from: locate(e.clientX, e.clientY).minute, moved: false };
    if (e.pointerType === 'mouse') return begin(e, g);
    // Touch: a swipe scrolls, so a drag starts only after a long press.
    const el = e.currentTarget;
    const { pointerId, clientX, clientY } = e;
    cancelPress();
    pointer.current = { x: clientX, y: clientY, startX: clientX, startY: clientY };
    const timer = window.setTimeout(() => {
      if (!el.isConnected) return;
      gesture.current = { ...g, moved: true };
      el.setPointerCapture(pointerId);
      navigator.vibrate?.(10);
      update();
    }, LONG_PRESS);
    press.current = { timer, end: () => clearTimeout(timer) };
  };

  const cancelPress = () => {
    press.current?.end();
    press.current = null;
  };

  /** Redraw the preview for where the pointer is now. */
  const update = () => {
    const g = gesture.current;
    if (!g?.moved) return;
    const pos = locate(pointer.current.x, pointer.current.y);
    if (g.kind === 'create') {
      const m = snap(pos.minute);
      setCreatePreview({ day: g.day, start: Math.min(g.from, m), end: Math.max(g.from + SNAP, m) });
      return;
    }
    const { key, day, start, end, title, color } = g.occ;
    const by = snap(pos.minute - g.from);
    if (g.kind === 'resize') {
      setPreview({ key, day, start, end: clamp(end + by, Math.min(start + SNAP, MINUTES_IN_DAY), MINUTES_IN_DAY), title, color });
    } else {
      const top = clamp(start + by, 0, MINUTES_IN_DAY - (end - start));
      setPreview({ key, day: pos.day, start: top, end: top + end - start, title, color });
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const p = pointer.current;
    p.x = e.clientX;
    p.y = e.clientY;
    const far = Math.hypot(p.x - p.startX, p.y - p.startY);
    const g = gesture.current;
    if (!g) {
      if (far > DRAG_THRESHOLD * 2) cancelPress();
      return;
    }
    if (!g.moved && far < DRAG_THRESHOLD) return;
    g.moved = true;
    update();
  };

  const finish = () => {
    cancelPress();
    gesture.current = null;
    setPreview(null);
    setCreatePreview(null);
  };

  const onPointerUp = (e: PointerEvent) => {
    const g = gesture.current;
    pointer.current.x = e.clientX;
    pointer.current.y = e.clientY;
    update();
    const { move, create } = latest.current;
    finish();
    if (!g?.moved) return;
    suppressClick.current = true;
    setTimeout(() => (suppressClick.current = false), 0);
    if (g.kind === 'create') {
      if (create) props.onCreate(create);
    } else if (move && (move.day !== g.occ.day || move.start !== g.occ.start || move.end !== g.occ.end)) {
      props.onMove(g.occ, g.kind === 'resize' ? { end: move.end } : { day: move.day, start: move.start, end: move.end });
    }
  };

  // While something is being dragged: scroll at the edges, let Esc cancel,
  // and stop the page from scrolling under a finger.
  const dragging = !!(preview || createPreview);
  const updateRef = useRef(update);
  updateRef.current = update;
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (!dragging) return;
    let frame = requestAnimationFrame(function tick() {
      const el = scrollRef.current!;
      const box = el.getBoundingClientRect();
      const { y } = pointer.current;
      const by = y < box.top + EDGE ? y - box.top - EDGE : y > box.bottom - EDGE ? y - box.bottom + EDGE : 0;
      if (by) {
        const before = el.scrollTop;
        el.scrollTop += clamp(by / 3, -12, 12);
        if (el.scrollTop !== before) updateRef.current();
      }
      frame = requestAnimationFrame(tick);
    });
    const onKey = (e: globalThis.KeyboardEvent) => {
      e.stopPropagation(); // no shortcuts in the middle of a drag
      if (e.key !== 'Escape') return;
      e.preventDefault();
      finishRef.current();
      suppressClick.current = true;
      addEventListener('pointerup', () => setTimeout(() => (suppressClick.current = false), 0), { once: true });
    };
    addEventListener('keydown', onKey, true);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('keydown', onKey, true);
    };
  }, [dragging]);
  useEffect(() => {
    const body = bodyRef.current!;
    const hold = (e: Event) => gesture.current && e.preventDefault();
    body.addEventListener('touchmove', hold, { passive: false });
    body.addEventListener('contextmenu', hold);
    return () => {
      cancelPress();
      body.removeEventListener('touchmove', hold);
      body.removeEventListener('contextmenu', hold);
    };
  }, []);

  // A click (mouse without a drag, or a tap) on empty time makes a 1-hour event.
  const onColumnClick = (e: MouseEvent<HTMLDivElement>, day: string) => {
    if (suppressClick.current || e.target !== e.currentTarget) return;
    const start = Math.floor(locate(e.clientX, e.clientY).minute / 30) * 30;
    props.onCreate({ day, start: Math.min(start, MINUTES_IN_DAY - 60), end: Math.min(start, MINUTES_IN_DAY - 60) + 60 });
  };

  const pct = (minutes: number) => `${(minutes / MINUTES_IN_DAY) * 100}%`;
  const vertical = (e: { start: number; end: number }) => {
    const box = drawnSpan(e.start, e.end);
    return { top: pct(box.start), height: pct(box.end - box.start) };
  };

  return (
    <div className="grid" style={{ ['--days' as string]: days.length }}>
      <div className="grid-head">
        <div className="gutter-head" />
        {days.map((d) => (
          <button
            key={d}
            className={`day-head${d === todayKey ? ' is-today' : ''}`}
            onClick={() => props.onPickDay(d)}
          >
            <span className="day-head-name">{formatWeekday(d)}</span>
            <span className="day-head-num">{parseDay(d).getDate()}</span>
            <span className="visually-hidden">{formatMonth(d)}, open day view</span>
          </button>
        ))}
      </div>
      <div className="grid-scroll" ref={scrollRef} onScroll={update}>
        <div className="grid-inner">
          <div className="gutter" aria-hidden="true">
            {HOURS.map((h) => (
              <div key={h} className="gutter-hour">
                <span>{formatHourLabel(h)}</span>
              </div>
            ))}
          </div>
          <div className="grid-body" ref={bodyRef} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={finish}>
            {days.map((d) => {
              const list = byDay.get(d) ?? [];
              const placed = layoutDay(list.map((o) => ({ id: o.key, ...drawnSpan(o.start, o.end) })));
              const ghost = createPreview?.day === d ? createPreview : draft?.day === d ? draft : null;
              return (
                <div
                  key={d}
                  className="day-col"
                  data-day={d}
                  onPointerDown={(e) => onColumnPointerDown(e, d)}
                  onClick={(e) => onColumnClick(e, d)}
                  aria-label={`${formatLongDate(d)}`}
                  role="group"
                >
                  {list.map((o) => {
                    const p = placed.get(o.key)!;
                    const moving = preview?.key === o.key;
                    if (moving && preview.day !== d) return null;
                    const start = moving ? preview.start : o.start;
                    const end = moving ? preview.end : o.end;
                    const short = end - start < 45;
                    return (
                      <button
                        key={o.key}
                        className={`event color-${o.color}${moving ? ' is-moving' : ''}${short ? ' is-short' : ''}${end - start >= 75 ? ' is-tall' : ''}`}
                        style={{
                          ...vertical({ start, end }),
                          left: moving ? 0 : `calc((100% - var(--gap-r)) * ${p.column / p.columns})`,
                          width: moving ? 'calc(100% - var(--gap-r))' : `calc((100% - var(--gap-r)) * ${p.span / p.columns} - 2px)`,
                        }}
                        data-key={o.key}
                        onPointerDown={(e) => onEventPointerDown(e, o, 'move')}
                        onClick={() => !suppressClick.current && props.onOpen(o)}
                        onKeyDown={(e) => props.onEventKey(e, o)}
                        aria-label={eventLabel({ ...o, start, end })}
                      >
                        <span className="event-title">{o.title || '(No title)'} </span>
                        <span className="event-time">
                          {formatTime(start)} – {formatTime(end)}
                        </span>
                        <span
                          className="event-resize"
                          aria-hidden="true"
                          onPointerDown={(e) => onEventPointerDown(e, o, 'resize')}
                        />
                      </button>
                    );
                  })}
                  {preview && preview.day === d && !list.some((o) => o.key === preview.key) && (
                    <div className={`event color-${preview.color} is-moving`} style={{ ...vertical(preview), left: 0, width: 'calc(100% - var(--gap-r))' }}>
                      <span className="event-title">{preview.title || '(No title)'}</span>
                      <span className="event-time">
                        {formatTime(preview.start)} – {formatTime(preview.end)}
                      </span>
                    </div>
                  )}
                  {ghost && (
                    <div className="event is-draft" style={{ ...vertical(ghost), left: 0, width: 'calc(100% - var(--gap-r))' }}>
                      <span className="event-title">(No title)</span>
                      <span className="event-time">
                        {formatTime(ghost.start)} – {formatTime(ghost.end)}
                      </span>
                    </div>
                  )}
                  {d === todayKey && <div className="now-line" style={{ top: pct(now) }} aria-hidden="true" />}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
