import { ReactNode, useLayoutEffect, useRef } from 'react';

// A native <dialog> opened with showModal(): the browser traps focus,
// closes it on Esc and puts focus back where it was.
export function Modal({
  label,
  onClose,
  children,
  className = '',
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  // A layout effect, so close() runs while the dialog is still in the page;
  // only then does the browser put focus back.
  useLayoutEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal();
      d.scrollTop = 0; // focusing a button at the bottom would hide the top
    }
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${className}`}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // The backdrop belongs to the dialog element itself. The press has to
      // start there too: selecting text and letting go outside is not a click.
      onPointerDown={(e) => (pressedOutside.current = e.target === ref.current)}
      onClick={(e) => {
        if (e.target === ref.current && pressedOutside.current) onClose();
      }}
    >
      {children}
    </dialog>
  );
}
