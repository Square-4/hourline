import { KeyboardEvent } from 'react';
import { formatLongDate, formatTime, today } from '../lib/dates';
import { inOrder } from '../lib/eventKeys';
import { eventLabel, Occurrence } from '../lib/events';

interface Props {
  days: string[];
  occurrences: Occurrence[];
  onOpen: (occ: Occurrence) => void;
  onEventKey: (e: KeyboardEvent, occ: Occurrence) => void;
}

/** Four weeks as a list: only the days that have something on them. */
export function Schedule({ days, occurrences, onOpen, onEventKey }: Props) {
  const sorted = inOrder(occurrences);
  const todayKey = today();
  return (
    <div className="schedule">
      {days
        .filter((d) => sorted.some((o) => o.day === d))
        .map((d) => (
          <section key={d} data-day={d}>
            <h2 className={d === todayKey ? 'is-today' : ''}>
              {formatLongDate(d)}
              {d === todayKey && ' (today)'}
            </h2>
            {sorted
              .filter((o) => o.day === d)
              .map((o) => (
                <button key={o.key} className="row" data-key={o.key} onClick={() => onOpen(o)} onKeyDown={(e) => onEventKey(e, o)} aria-label={eventLabel(o, 'time-title')}>
                  <span className={`dot color-${o.color}`} />
                  <span className="row-time">
                    {formatTime(o.start)} – {formatTime(o.end)}{' '}
                  </span>
                  <span className="row-title">{o.title || '(No title)'}</span>
                </button>
              ))}
          </section>
        ))}
    </div>
  );
}
