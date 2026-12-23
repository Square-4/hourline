import { KeyboardEvent, MouseEvent, PointerEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  addDays,
  clamp,
  formatHourLabel,
  formatLongDate,
  formatTime,
  formatWeekday,
  MINUTES_IN_DAY,
  parseDay,
  snap,
  SNAP,
  today,
} from '../lib/dates';
import type { Occurrence, Patch } from '../lib/events';
import { layoutDay } from '../lib/layout';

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
  onDelete: (occ: Occurrence) => void;
  onFocusEvent: (occ: Occurrence | null) => void;
  onPickDay: (day: string) => void;
}

type Gesture =
  | { kind: 'create'; day: string; anchor: number; startY: number; moved: boolean }
  | { kind: 'move' | 'resize'; occ: Occurrence; startX: number; startY: number; moved: boolean };

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const DRAG_THRESHOLD = 4;

export function Grid(props: Props) {
  const { days, occurrences, draft, now } = props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const [preview, setPreview] = useState<{ key: string; day: string; start: number; end: number; title: string; color: string } | null>(null);
  const [createPreview, setCreatePreview] = useState<Draft | null>(null);
  const todayKey = today();

  // Open scrolled to 7 AM, as the reference app does.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = (el.scrollHeight / 24) * 7;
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

  const onColumnPointerDown = (e: PointerEvent<HTMLDivElement>, day: string) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target !== e.currentTarget) return;
    const { minute } = locate(e.clientX, e.clientY);
    const anchor = Math.floor(minute / SNAP) * SNAP;
    gesture.current = { kind: 'create', day, anchor, startY: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onEventPointerDown = (e: PointerEvent<HTMLElement>, occ: Occurrence, kind: 'move' | 'resize') => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    e.stopPropagation();
    gesture.current = { kind, occ, startX: e.clientX, startY: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    const dx = g.kind === 'create' ? 0 : e.clientX - g.startX;
    if (!g.moved && Math.hypot(dx, e.clientY - g.startY) < DRAG_THRESHOLD) return;
    g.moved = true;
    const pos = locate(e.clientX, e.clientY);
    if (g.kind === 'create') {
      const m = snap(pos.minute);
      setCreatePreview({
        day: g.day,
        start: Math.min(g.anchor, m),
        end: Math.max(g.anchor + SNAP, m),
      });
      return;
    }
    const rect = bodyRef.current!.getBoundingClientRect();
    const deltaMin = snap(((e.clientY - g.startY) / rect.height) * MINUTES_IN_DAY);
    const { occ } = g;
    if (g.kind === 'resize') {
      setPreview({ key: occ.key, day: occ.day, start: occ.start, end: clamp(occ.end + deltaMin, occ.start + SNAP, MINUTES_IN_DAY), title: occ.title, color: occ.color });
    } else {
      const length = occ.end - occ.start;
      const start = clamp(occ.start + deltaMin, 0, MINUTES_IN_DAY - length);
      setPreview({ key: occ.key, day: pos.day, start, end: start + length, title: occ.title, color: occ.color });
    }
  };

  const onPointerUp = () => {
    const g = gesture.current;
    gesture.current = null;
    if (!g?.moved) return;
    suppressClick.current = true;
    setTimeout(() => (suppressClick.current = false), 0);
    if (g.kind === 'create') {
      if (createPreview) props.onCreate(createPreview);
      setCreatePreview(null);
      return;
    }
    if (preview && (preview.day !== g.occ.day || preview.start !== g.occ.start || preview.end !== g.occ.end)) {
      const patch: Patch =
        g.kind === 'resize' ? { end: preview.end } : { day: preview.day, start: preview.start, end: preview.end };
      props.onMove(g.occ, patch);
    }
    setPreview(null);
  };

  const onPointerCancel = () => {
    gesture.current = null;
    setPreview(null);
    setCreatePreview(null);
  };

  // A click (mouse without a drag, or a tap) on empty time makes a 1-hour event.
  const onColumnClick = (e: MouseEvent<HTMLDivElement>, day: string) => {
    if (suppressClick.current || e.target !== e.currentTarget) return;
    const start = Math.floor(locate(e.clientX, e.clientY).minute / 30) * 30;
    props.onCreate({ day, start: Math.min(start, MINUTES_IN_DAY - 60), end: Math.min(start, MINUTES_IN_DAY - 60) + 60 });
  };

  // Keyboard version of every drag: Alt+arrows move, Alt+Shift+Up/Down resize.
  const onEventKeyDown = (e: KeyboardEvent, occ: Occurrence) => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      props.onDelete(occ);
      return;
    }
    if (!e.altKey) return;
    const length = occ.end - occ.start;
    let patch: Patch | null = null;
    if (e.shiftKey && e.key === 'ArrowUp' && length > SNAP) patch = { end: occ.end - SNAP };
    else if (e.shiftKey && e.key === 'ArrowDown' && occ.end < MINUTES_IN_DAY) patch = { end: occ.end + SNAP };
    else if (e.key === 'ArrowUp' && occ.start > 0) patch = { start: occ.start - SNAP, end: occ.end - SNAP };
    else if (e.key === 'ArrowDown' && occ.end < MINUTES_IN_DAY) patch = { start: occ.start + SNAP, end: occ.end + SNAP };
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      patch = { day: addDays(occ.day, e.key === 'ArrowLeft' ? -1 : 1) };
    }
    if (patch) {
      e.preventDefault();
      props.onMove(occ, patch);
    }
  };

  const pct = (minutes: number) => `${(minutes / MINUTES_IN_DAY) * 100}%`;

  return (
    <div className="grid" style={{ ['--days' as string]: days.length }}>
      <div className="grid-head" role="row">
        <div className="gutter-head" />
        {days.map((d) => (
          <button
            key={d}
            className={`day-head${d === todayKey ? ' is-today' : ''}`}
            onClick={() => props.onPickDay(d)}
            aria-label={`${formatLongDate(d)}, open day view`}
          >
            <span className="day-head-name">{formatWeekday(d)}</span>
            <span className="day-head-num">{parseDay(d).getDate()}</span>
          </button>
        ))}
      </div>
      <div className="grid-scroll" ref={scrollRef}>
        <div className="grid-inner">
          <div className="gutter" aria-hidden="true">
            {HOURS.map((h) => (
              <div key={h} className="gutter-hour">
                <span>{formatHourLabel(h)}</span>
              </div>
            ))}
          </div>
          <div className="grid-body" ref={bodyRef} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}>
            {days.map((d) => {
              const list = byDay.get(d) ?? [];
              const placed = layoutDay(list.map((o) => ({ id: o.key, start: o.start, end: o.end })));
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
                        className={`event color-${o.color}${moving ? ' is-moving' : ''}${short ? ' is-short' : ''}`}
                        style={{
                          top: pct(start),
                          height: pct(end - start),
                          left: moving ? 0 : `calc((100% - var(--gap-r)) * ${p.column / p.columns})`,
                          width: moving ? 'calc(100% - var(--gap-r))' : `calc((100% - var(--gap-r)) * ${p.span / p.columns} - 2px)`,
                        }}
                        data-key={o.key}
                        onPointerDown={(e) => onEventPointerDown(e, o, 'move')}
                        onClick={() => !suppressClick.current && props.onOpen(o)}
                        onKeyDown={(e) => onEventKeyDown(e, o)}
                        onFocus={() => props.onFocusEvent(o)}
                        onBlur={() => props.onFocusEvent(null)}
                        aria-label={`${o.title || '(No title)'}, ${formatTime(start)} to ${formatTime(end)}, ${formatLongDate(d)}${o.seriesId ? ', repeating' : ''}`}
                      >
                        <span className="event-title">{o.title || '(No title)'}</span>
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
                    <div className={`event color-${preview.color} is-moving`} style={{ top: pct(preview.start), height: pct(preview.end - preview.start), left: 0, width: 'calc(100% - var(--gap-r))' }}>
                      <span className="event-title">{preview.title || '(No title)'}</span>
                      <span className="event-time">
                        {formatTime(preview.start)} – {formatTime(preview.end)}
                      </span>
                    </div>
                  )}
                  {ghost && (
                    <div className="event is-draft" style={{ top: pct(ghost.start), height: pct(ghost.end - ghost.start), left: 0, width: 'calc(100% - var(--gap-r))' }}>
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
