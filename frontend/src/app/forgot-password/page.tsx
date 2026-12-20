import type { Metadata } from "next";
import { DemoAuthNotice, ResetPasswordFlow } from "@/features/account/AuthForms";
import styles from "@/components/layout/Page.module.css";

export const metadata: Metadata = { title: "Reset your password (demo)" };

export default function ForgotPasswordPage() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Account demo</p>
        <h1 className={styles.title}>Reset your password</h1>
        <DemoAuthNotice />
      </header>
      <ResetPasswordFlow />
    </div>
  );
}
