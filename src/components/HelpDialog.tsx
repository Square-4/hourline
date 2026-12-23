import { Modal } from './Modal';

// One table drives this sheet and is the same list App.tsx handles.
export const SHORTCUTS: [string, string][] = [
  ['c', 'Create an event'],
  ['e or Enter', 'Open the focused event'],
  ['Delete or Backspace', 'Delete the focused event'],
  ['Alt + arrow keys', 'Move the focused event by 15 minutes or a day'],
  ['Alt + Shift + ↑ / ↓', 'Make the focused event shorter or longer'],
  ['z', 'Undo'],
  ['Shift + z', 'Redo'],
  ['t', 'Go to today'],
  ['j or n', 'Next range'],
  ['k or p', 'Previous range'],
  ['1 or d', 'Day view'],
  ['2 or w', 'Week view'],
  ['3 or x', '3-day view'],
  ['Ctrl + s', 'Save, inside the editor'],
  ['Esc', 'Close a dialog'],
  ['?', 'Show this list'],
];

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal label="Keyboard shortcuts" onClose={onClose}>
      <div className="modal-body">
        <h2 className="modal-title">Keyboard shortcuts</h2>
        <table className="shortcuts">
          <tbody>
            {SHORTCUTS.map(([keys, what]) => (
              <tr key={keys}>
                <th scope="row">
                  <kbd>{keys}</kbd>
                </th>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">Drag on empty time to create, drag an event to move it, drag its bottom edge to resize.</p>
        <div className="modal-actions">
          <span className="spacer" />
          <button type="button" className="btn btn-primary" onClick={onClose} autoFocus>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
