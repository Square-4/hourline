import { FormEvent, useState } from 'react';
import type { Scope } from '../lib/events';
import { Modal } from './Modal';

const LABELS: Record<Scope, string> = {
  this: 'This event',
  following: 'This and following events',
  all: 'All events',
};

export function ScopeDialog({
  action,
  allowThis,
  onChoose,
  onClose,
}: {
  action: 'edit' | 'delete';
  allowThis: boolean;
  onChoose: (scope: Scope) => void;
  onClose: () => void;
}) {
  const options: Scope[] = allowThis ? ['this', 'following', 'all'] : ['following', 'all'];
  const [scope, setScope] = useState<Scope>(options[0]);
  const heading = action === 'edit' ? 'Edit recurring event' : 'Delete recurring event';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onChoose(scope);
  };
  return (
    <Modal label={heading} onClose={onClose} className="modal-small">
      <form className="modal-body" onSubmit={submit}>
        <h2 className="modal-title">{heading}</h2>
        <fieldset className="scope-options">
          <legend className="visually-hidden">Which events</legend>
          {options.map((s) => (
            <label key={s}>
              <input type="radio" name="scope" value={s} checked={scope === s} onChange={() => setScope(s)} autoFocus={s === options[0]} />
              {LABELS[s]}
            </label>
          ))}
        </fieldset>
        <div className="modal-actions">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            OK
          </button>
        </div>
      </form>
    </Modal>
  );
}
