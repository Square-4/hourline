import { SHORTCUTS } from '../lib/shortcuts';
import { Modal } from './Modal';

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal label="Keyboard shortcuts" onClose={onClose}>
      <div className="modal-body">
        <h2 className="modal-title">Keyboard shortcuts</h2>
        <table className="shortcuts">
          <tbody>
            {SHORTCUTS.map(({ show, does }) => (
              <tr key={show}>
                <th scope="row">
                  <kbd>{show}</kbd>
                </th>
                <td>{does}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">With a mouse: drag on empty time to create, drag an event to move it, drag its bottom edge to resize. On a phone: tap to create, press and hold an event to drag it.</p>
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
