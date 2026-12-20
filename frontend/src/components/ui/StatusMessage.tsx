import type { ReactNode } from "react";
import styles from "./StatusMessage.module.css";

type StatusMessageProps = {
  tone: "info" | "success" | "warning" | "error";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
};

// Warnings and errors use role="alert" so they are announced at once; information and success are announced politely.
export function StatusMessage({ tone, title, children, action }: StatusMessageProps) {
  const urgent = tone === "warning" || tone === "error";
  return (
    <div role={urgent ? "alert" : "status"} className={`${styles.message} ${styles[tone]}`}>
      <p className={styles.title}>{title}</p>
      {children ? <div className={styles.body}>{children}</div> : null}
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}
