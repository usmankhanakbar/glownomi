import type { Metadata } from "next";
import { AdminOverview } from "@/features/admin/AdminPanels";
import styles from "@/components/layout/Page.module.css";

export const metadata: Metadata = { title: "Overview" };

export default function AdminOverviewPage() {
  return (
    <>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Admin demo</p>
        <h1 className={styles.title}>Overview</h1>
      </header>
      <AdminOverview />
    </>
  );
}
