import { KeyboardEvent, useLayoutEffect, useRef, useState } from 'react';
import { formatLongDate, formatTime, formatWeekday, parseDay, today } from '../lib/dates';
import { inOrder } from '../lib/eventKeys';
import { eventLabel, Occurrence } from '../lib/events';
import type { Draft } from './Grid';

interface Props {
  days: string[];
  /** 'YYYY-MM' of the month in the title; other days are dimmed. */
  month: string;
  occurrences: Occurrence[];
  onOpen: (occ: Occurrence) => void;
  onCreate: (draft: Draft) => void;
  onEventKey: (e: KeyboardEvent, occ: Occurrence) => void;
  onPickDay: (day: string) => void;
}

const HEAD = 30;
const CHIP = 24; // 22px box + 2px gap: the smallest comfortable tap target

export function Month({ days, month, occurrences, onOpen, onCreate, onEventKey, onPickDay }: Props) {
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
              className={`month-day${d.startsWith(month) ? '' : ' is-other'}`}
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
                  className={`chip color-${o.color}`}
                  data-key={o.key}
                  onClick={() => onOpen(o)}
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
