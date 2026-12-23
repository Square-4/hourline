import { FormEvent, KeyboardEvent, useRef, useState } from 'react';
import { formatWeekday, fromTimeInput, isDayKey, MINUTES_IN_DAY, toTimeInput, weekday } from '../lib/dates';
import { Color, COLORS, Freq } from '../lib/events';
import { Modal } from './Modal';

export interface EditorValues {
  title: string;
  day: string;
  start: number;
  end: number;
  color: Color;
  repeat: Freq | 'none';
}

interface Props {
  heading: string;
  initial: EditorValues;
  canDelete: boolean;
  onSave: (v: EditorValues) => void;
  onDelete: () => void;
  onClose: () => void;
}

export function EventEditor({ heading, initial, canDelete, onSave, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(initial.title);
  const [day, setDay] = useState(initial.day);
  const [start, setStart] = useState(toTimeInput(initial.start));
  const [end, setEnd] = useState(toTimeInput(initial.end));
  const [color, setColor] = useState<Color>(initial.color);
  const [repeat, setRepeat] = useState<Freq | 'none'>(initial.repeat);
  const [error, setError] = useState('');

  // Changing the start keeps the event's length, as in the reference app.
  const length = useRef(initial.end - initial.start);
  const changeStart = (value: string) => {
    setStart(value);
    const s = fromTimeInput(value);
    if (s !== null && length.current > 0) setEnd(toTimeInput(Math.min(s + length.current, MINUTES_IN_DAY)));
  };
  const changeEnd = (value: string) => {
    setEnd(value);
    const s = fromTimeInput(start);
    const en = fromTimeInput(value);
    if (s !== null && en !== null) length.current = en - s;
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const s = fromTimeInput(start);
    const en = fromTimeInput(end);
    if (!isDayKey(day)) return setError('Choose a date between 1900 and 2199.');
    if (s === null || en === null) return setError('Enter both times.');
    if (en <= s) return setError('The end time must be after the start time.');
    if (repeat === 'weekdays' && (weekday(day) === 0 || weekday(day) === 6))
      return setError('"Every weekday" has to start on a Monday to Friday. Choose another date or repeat.');
    onSave({ title: title.trim(), day, start: s, end: en, color, repeat });
  };

  // Ctrl/Cmd+S saves from inside the editor, as in the reference app.
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      submit();
    }
  };

  return (
    <Modal label={heading} onClose={onClose}>
      <form className="modal-body editor" onSubmit={submit} onKeyDown={onKeyDown} noValidate>
        <h2 className="modal-title">{heading}</h2>
        <input
          className="editor-title"
          aria-label="Title"
          placeholder="Add title"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
        />
        <div className="editor-row">
          <label>
            Date
            <input type="date" min="1900-01-01" max="2199-12-31" value={day} onChange={(e) => setDay(e.target.value)} required />
          </label>
          <label>
            Starts
            <input type="time" step={900} value={start} onChange={(e) => changeStart(e.target.value)} required />
          </label>
          <label>
            Ends
            <input type="time" step={900} value={end} onChange={(e) => changeEnd(e.target.value)} required />
          </label>
        </div>
        <label className="editor-repeat">
          Repeat
          <select value={repeat} onChange={(e) => setRepeat(e.target.value as Freq | 'none')}>
            <option value="none">Does not repeat</option>
            <option value="daily">Daily</option>
            <option value="weekdays">Every weekday (Mon–Fri)</option>
            <option value="weekly">Weekly on {isDayKey(day) ? formatWeekday(day) : 'this day'}</option>
          </select>
        </label>
        <fieldset className="editor-colors">
          <legend>Colour</legend>
          {COLORS.map((c) => (
            <label key={c} className={`swatch color-${c}`}>
              <input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} />
              <span className="visually-hidden">{c}</span>
            </label>
          ))}
        </fieldset>
        {error && (
          <p className="editor-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          {canDelete && (
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              Delete
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
