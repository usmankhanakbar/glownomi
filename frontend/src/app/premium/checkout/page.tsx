import type { Metadata } from "next";
import Link from "next/link";
import { CheckoutPreview } from "@/features/premium/CheckoutPreview";
import styles from "@/components/layout/Page.module.css";

export const metadata: Metadata = { title: "Checkout preview" };

export default function CheckoutPage() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p>
          <Link href="/premium">Back to plans</Link>
        </p>
        <p className={styles.eyebrow}>Premium preview</p>
        <h1 className={styles.title}>Checkout preview</h1>
        <p className={styles.notice}>
          <strong>Preview only.</strong> No payment is collected, no subscription is created and nothing is activated.
        </p>
      </header>
      <CheckoutPreview />
    </div>
  );
}
