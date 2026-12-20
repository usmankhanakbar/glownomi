"use client";

import { useId, type ReactNode } from "react";
import { Modal } from "@/components/ui/Modal";
import styles from "./Routine.module.css";

type RoutineDialogProps = {
  open: boolean;
  onClose: () => void;
  kicker: string;
  title: string;
  lead?: string;
  returnFocusId?: string;
  children: ReactNode;
};

// The prototype's routine dialog (.rb-dialog): close button, small heading, title and lead, then the body.
export function RoutineDialog({ open, onClose, kicker, title, lead, returnFocusId, children }: RoutineDialogProps) {
  const titleId = useId();
  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} className={styles.dialog} returnFocusId={returnFocusId}>
      <div className={styles.dialogTop}>
        <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
          ×
        </button>
      </div>
      <div className={styles.dialogHead}>
        <small>{kicker}</small>
        <h2 id={titleId}>{title}</h2>
        {lead ? <p>{lead}</p> : null}
      </div>
      <div className={styles.dialogBody}>{children}</div>
    </Modal>
  );
}
