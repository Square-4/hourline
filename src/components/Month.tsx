import { KeyboardEvent, PointerEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatLongDate, formatTime, formatWeekday, parseDay, today } from '../lib/dates';
import { inOrder } from '../lib/eventKeys';
import { eventLabel, Occurrence, Patch } from '../lib/events';
import type { Draft } from './Grid';

interface Props {
  days: string[];
  /** 'YYYY-MM' of the month in the title; other days are dimmed. */
  month: string;
  occurrences: Occurrence[];
  onOpen: (occ: Occurrence) => void;
  onCreate: (draft: Draft) => void;
  onMove: (occ: Occurrence, patch: Patch) => void;
  onEventKey: (e: KeyboardEvent, occ: Occurrence) => void;
  onPickDay: (day: string) => void;
}

const HEAD = 30;
const CHIP = 24; // 22px box + 2px gap: the smallest comfortable tap target

export function Month({ days, month, occurrences, onOpen, onCreate, onMove, onEventKey, onPickDay }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const weeks = days.length / 7;
  const [room, setRoom] = useState(3);

  // As many events per day as fit; the rest go behind "+N more".
  useLayoutEffect(() => {
    const measure = () => setRoom(Math.max(1, Math.floor((ref.current!.clientHeight / weeks - HEAD) / CHIP)));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, [weeks]);

  // Drag to another day with the mouse. The day under the pointer lights up.
  const press = useRef<{ occ: Occurrence; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState<{ key: string; over: string | null } | null>(null);
  const dayAt = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.month-day')?.dataset.day ?? null;

  const onPointerDown = (e: PointerEvent<HTMLElement>, occ: Occurrence) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    press.current = { occ, x: e.clientX, y: e.clientY };
    suppressClick.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    const p = press.current;
    if (!p || (!drag && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4)) return;
    suppressClick.current = true;
    setDrag({ key: p.occ.key, over: dayAt(e) });
  };
  const onPointerUp = (e: PointerEvent) => {
    const p = press.current;
    const day = dayAt(e);
    stopDrag();
    if (p && drag && day && day !== p.occ.day) onMove(p.occ, { day });
  };
  const stopDrag = () => {
    press.current = null;
    setDrag(null);
  };
  const dragging = !!drag;
  useEffect(() => {
    if (!dragging) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      e.stopPropagation(); // no shortcuts in the middle of a drag
      if (e.key === 'Escape') stopDrag();
    };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, [dragging]);

  const todayKey = today();
  const byDay = new Map<string, Occurrence[]>();
  for (const o of inOrder(occurrences)) byDay.set(o.day, [...(byDay.get(o.day) ?? []), o]);

  return (
    <div className="month">
      <div className="month-head" aria-hidden="true">
        {days.slice(0, 7).map((d) => (
          <span key={d}>{formatWeekday(d)}</span>
        ))}
      </div>
      <div className="month-body" ref={ref} style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {days.map((d) => {
          const list = byDay.get(d) ?? [];
          const shown = list.length > room ? list.slice(0, room - 1) : list;
          return (
            <div
              key={d}
              className={`month-day${d.startsWith(month) ? '' : ' is-other'}${drag?.over === d ? ' is-target' : ''}`}
              data-day={d}
              role="group"
              aria-label={formatLongDate(d)}
              onClick={(e) => e.target === e.currentTarget && onCreate({ day: d, start: 540, end: 600 })}
            >
              <button
                className={`month-num${d === todayKey ? ' is-today' : ''}`}
                onClick={() => onPickDay(d)}
                aria-label={`${formatLongDate(d)}, open day view`}
              >
                {parseDay(d).getDate()}
              </button>
              {shown.map((o) => (
                <button
                  key={o.key}
                  className={`chip color-${o.color}${drag?.key === o.key ? ' is-moving' : ''}`}
                  data-key={o.key}
                  onPointerDown={(e) => onPointerDown(e, o)}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={stopDrag}
                  onClick={(e) => (e.detail === 0 || !suppressClick.current) && onOpen(o)}
                  onKeyDown={(e) => onEventKey(e, o)}
                  aria-label={eventLabel(o, 'start-title')}
                >
                  <span className="chip-time">{formatTime(o.start)} </span>
                  {o.title || '(No title)'}
                </button>
              ))}
              {shown.length < list.length && (
                <button className="more" onClick={() => onPickDay(d)}>
                  +{list.length - shown.length}
                  <span className="hide-narrow"> more</span>
                  <span className="visually-hidden"> on {formatLongDate(d)}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
