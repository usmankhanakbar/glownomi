"use client";

import { useEffect, useRef, type ReactNode } from "react";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  className: string;
  children: ReactNode;
  // An element to focus once the dialog has closed, when the opener isn't the right place (or isn't known).
  returnFocusId?: string;
};

// A native modal dialog: it traps focus, closes on Escape and returns focus to the button that opened it.
export function Modal({ open, onClose, labelledBy, className, children, returnFocusId }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) {
      // Safari doesn't focus a clicked button, so the active element can be <body>; that's no opener to return to,
      // and focusing it would undo a caller that moves focus somewhere useful after the dialog closes.
      const active = document.activeElement;
      opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
      dialog.showModal();
    }
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      className={className}
      // React passes a nested dialog's close event up the tree; only this dialog's own close counts.
      onClose={(event) => {
        if (event.target !== event.currentTarget) return;
        // Focus is placed here, after the dialog has left the top layer; WebKit doesn't always restore it itself.
        const target = (returnFocusId && document.getElementById(returnFocusId)) || (opener.current?.isConnected ? opener.current : null);
        target?.focus();
        onClose();
      }}
    >
      {open ? children : null}
    </dialog>
  );
}
