"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import styles from "./Drawer.module.css";

type DrawerProps = {
  open: boolean;
  title: string;
  eyebrow?: string;
  onClose: () => void;
  children: ReactNode;
};

// The prototype's ingredient panel (.pdp-ingredient-dialog): a modal dialog pinned to the right edge. It traps focus,
// closes on Escape or the close button, and returns focus to whatever opened it.
export function Drawer({ open, title, eyebrow, onClose, children }: DrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      closeRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.drawer}
      aria-labelledby={titleId}
      onClose={() => {
        openerRef.current?.focus();
        onClose();
      }}
    >
      <div className={styles.header}>
        <div>
          {eyebrow ? <small className={styles.eyebrow}>{eyebrow}</small> : null}
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
        </div>
        <button ref={closeRef} type="button" className={styles.close} aria-label="Close" onClick={() => dialogRef.current?.close()}>
          ×
        </button>
      </div>
      <div className={styles.body}>{children}</div>
    </dialog>
  );
}
