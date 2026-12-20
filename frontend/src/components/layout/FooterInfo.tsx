"use client";

import { useId, useRef } from "react";
import styles from "./SiteFooter.module.css";

// A footer button that opens a short note in a modal dialog, like the prototype's Privacy and Affiliate disclosure.
// The native modal dialog traps focus, closes on Escape and returns focus to this button.
export function FooterInfo({ title, text }: { title: string; text: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <button type="button" className={styles.infoButton} onClick={() => dialogRef.current?.showModal()}>
        {title}
      </button>
      <dialog ref={dialogRef} aria-labelledby={titleId} className={styles.dialog}>
        <div className={styles.dialogHead}>
          <span>GlowNomi · Prototype</span>
          <button type="button" aria-label="Close" onClick={() => dialogRef.current?.close()}>
            ×
          </button>
        </div>
        <h2 id={titleId}>{title}</h2>
        <p>{text}</p>
      </dialog>
    </>
  );
}
