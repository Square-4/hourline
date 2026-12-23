import { useEffect, useState } from 'react';
import { addDays, dayKey, formatLongDate, parseDay, startOfWeek, today } from '../lib/dates';
import { Icon } from './Icon';

const monthTitle = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' });
const INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function MiniMonth({ selected, shown, onPick }: { selected: string; shown: string[]; onPick: (day: string) => void }) {
  const [month, setMonth] = useState(() => selected.slice(0, 7));
  useEffect(() => setMonth(selected.slice(0, 7)), [selected]);

  const first = `${month}-01`;
  const gridStart = startOfWeek(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const move = (n: number) => {
    const d = parseDay(first);
    d.setMonth(d.getMonth() + n);
    setMonth(dayKey(d).slice(0, 7));
  };
  const todayKey = today();

  return (
    <div className="mini">
      <div className="mini-head">
        <span className="mini-title">{monthTitle.format(parseDay(first))}</span>
        <button className="icon-btn small" onClick={() => move(-1)} aria-label="Previous month">
          <Icon name="left" size={16} />
        </button>
        <button className="icon-btn small" onClick={() => move(1)} aria-label="Next month">
          <Icon name="right" size={16} />
        </button>
      </div>
      <div className="mini-grid" role="group" aria-label="Pick a date">
        {INITIALS.map((d, i) => (
          <span key={i} className="mini-dow" aria-hidden="true">
            {d}
          </span>
        ))}
        {cells.map((d) => (
          <button
            key={d}
            className={[
              'mini-day',
              d.slice(0, 7) !== month && 'is-other',
              d === todayKey && 'is-today',
              shown.includes(d) && 'is-shown',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => onPick(d)}
            aria-label={formatLongDate(d)}
            aria-current={d === todayKey ? 'date' : undefined}
          >
            {parseDay(d).getDate()}
          </button>
        ))}
      </div>
    </div>
  );
}
