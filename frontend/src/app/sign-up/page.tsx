import type { Metadata } from "next";
import { DemoAuthNotice, SignUpForm } from "@/features/account/AuthForms";
import styles from "@/components/layout/Page.module.css";

export const metadata: Metadata = { title: "Create an account (demo)" };

export default function SignUpPage() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Account demo</p>
        <h1 className={styles.title}>Create an account</h1>
        <DemoAuthNotice />
      </header>
      <SignUpForm />
    </div>
  );
}
