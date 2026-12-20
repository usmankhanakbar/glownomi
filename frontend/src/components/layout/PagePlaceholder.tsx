import type { ReactNode } from "react";
import styles from "./PagePlaceholder.module.css";

type PagePlaceholderProps = {
  eyebrow: string;
  title: string;
  status?: string;
  children: ReactNode;
};

export function PagePlaceholder({ eyebrow, title, status, children }: PagePlaceholderProps) {
  return (
    <div className={styles.page}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h1 className={styles.title}>{title}</h1>
      <div className={styles.body}>{children}</div>
      {status ? <p className={styles.status}>{status}</p> : null}
    </div>
  );
}
