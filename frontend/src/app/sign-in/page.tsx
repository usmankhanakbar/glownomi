import type { Metadata } from "next";
import { DemoAuthNotice, SignInForm } from "@/features/account/AuthForms";
import styles from "@/components/layout/Page.module.css";

export const metadata: Metadata = { title: "Sign in (demo)" };

export default function SignInPage() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Account demo</p>
        <h1 className={styles.title}>Sign in</h1>
        <DemoAuthNotice />
      </header>
      <SignInForm />
    </div>
  );
}
