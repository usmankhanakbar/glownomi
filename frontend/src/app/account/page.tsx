import type { Metadata } from "next";
import Link from "next/link";
import { AccountDetails } from "@/features/account/AccountDetails";
import { BeautyPreferences } from "@/features/account/BeautyPreferences";
import { API_ENABLED } from "@/lib/api/config";
import styles from "@/components/layout/Page.module.css";

export const metadata: Metadata = { title: "Account" };

// Fictional, read-only details: there is no real account, so nothing about the person is entered or stored.
const DEMO_ACCOUNT = [
  { label: "Name", value: "Demo member" },
  { label: "Email", value: "demo.member@example.com" },
  { label: "Plan", value: "Free (demo)" },
];

export default function AccountPage() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Your space</p>
        <h1 className={styles.title}>Account</h1>
        <p className={styles.lede}>
          {API_ENABLED
            ? "Your account details and beauty preferences. When you’re signed in, what you save follows your account."
            : "Demo account details and your beauty preferences. There’s no real account or sign-in, and passwords are never stored."}
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="account-details-title">
        <h2 id="account-details-title" className={styles.panelTitle}>
          Account details
        </h2>
        <AccountDetails>
          <dl className={styles.facts}>
            {DEMO_ACCOUNT.map((row) => (
              <div key={row.label}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
          <p className={styles.small}>Example details for this demo. They can’t be changed, and nothing about you is stored.</p>
        </AccountDetails>
      </section>

      <section id="beauty-preferences" className={styles.panel} aria-labelledby="beauty-preferences-title">
        <h2 id="beauty-preferences-title" className={styles.panelTitle}>
          Beauty preferences
        </h2>
        <BeautyPreferences />
      </section>

      <section className={styles.panel} aria-labelledby="security-title">
        <h2 id="security-title" className={styles.panelTitle}>
          Sign-in and security
        </h2>
        <p>
          {API_ENABLED
            ? "Sign in, create an account or reset a forgotten password with a code sent by email."
            : "Try the separate demos below. None of them create an account, check a password or send an email."}
        </p>
        <ul className={styles.list}>
          <li>
            <Link href="/sign-in">{API_ENABLED ? "Sign in" : "Sign-in demo"}</Link>
          </li>
          <li>
            <Link href="/sign-up">{API_ENABLED ? "Create an account" : "Sign-up demo"}</Link>
          </li>
          <li>
            <Link href="/forgot-password">{API_ENABLED ? "Reset your password" : "Password reset demo"}</Link>
          </li>
        </ul>
      </section>

      <section className={styles.panel} aria-labelledby="membership-title">
        <h2 id="membership-title" className={styles.panelTitle}>
          Membership
        </h2>
        <p>
          {API_ENABLED
            ? "Free accounts include a few AI analyses; Premium makes them unlimited. Your current plan is shown above."
            : "You’re on the free demo plan. Premium is only a preview: its prices and some features are still to be decided."}
        </p>
        <p>
          <Link href="/premium">{API_ENABLED ? "See Premium" : "Explore the Premium preview"}</Link>
        </p>
      </section>
    </div>
  );
}
