import { KeyboardEvent, useMemo, useRef, useState } from 'react';
import { formatLongDate, formatTime, today } from '../lib/dates';
import { CalEvent, Occurrence } from '../lib/events';
import { searchEvents } from '../lib/search';
import { Modal } from './Modal';

const LIMIT = 30;

export function SearchDialog({ events, onPick, onClose }: { events: CalEvent[]; onPick: (occ: Occurrence) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchEvents(events, query, today()), [events, query]);
  const list = useRef<HTMLDivElement>(null);

  // Arrow keys walk from the box into the results and back.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const stops = [...list.current!.querySelectorAll<HTMLElement>('input, .result')];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    stops[Math.min(Math.max(at + (e.key === 'ArrowDown' ? 1 : -1), 0), stops.length - 1)].focus();
  };

  return (
    <Modal label="Search events" onClose={onClose}>
      <div className="modal-body search" ref={list} onKeyDown={onKeyDown}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (results[0]) onPick(results[0]);
          }}
        >
          <input
            className="editor-title"
            type="text" // type="search" would need Esc twice: once to clear, once to close
            role="searchbox"
            inputMode="search"
            enterKeyHint="search"
            aria-label="Search events"
            placeholder="Search events"
            value={query}
            maxLength={120}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
        <p className="muted" role="status">
          {!query.trim()
            ? 'Type part of a title. Enter opens the first result.'
            : results.length
              ? results.length > LIMIT
                ? `Showing the first ${LIMIT} of ${results.length} results`
                : `${results.length} ${results.length === 1 ? 'result' : 'results'}`
              : `No events match “${query.trim()}”.`}
        </p>
        {results.slice(0, LIMIT).map((o) => (
          <button key={o.key} className="result" onClick={() => onPick(o)}>
            <span className={`dot color-${o.color}`} />
            <span className="row-title">{o.title}</span>
            <span className="muted">
              {formatLongDate(o.day)}, {formatTime(o.start)}
              {o.seriesId ? ' (repeats)' : ''}
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
