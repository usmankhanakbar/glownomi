import type { Metadata } from "next";
import Link from "next/link";
import { PreferencesSummary } from "@/features/account/BeautyPreferences";
import { ProfileShelves } from "@/features/shelves/ShelvesOverview";
import styles from "@/components/layout/Page.module.css";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Your space</p>
        <h1 className={styles.title}>Profile</h1>
        <p className={styles.lede}>A demo profile kept in this browser only. There’s no real account behind it.</p>
      </header>

      <section className={styles.panel} aria-labelledby="profile-preferences-title">
        <h2 id="profile-preferences-title" className={styles.panelTitle}>
          Beauty preferences
        </h2>
        <PreferencesSummary />
      </section>

      <section className={styles.stack} aria-labelledby="profile-shelves-title">
        <h2 id="profile-shelves-title" className={styles.panelTitle}>
          Your shelves
        </h2>
        <ProfileShelves />
      </section>

      <nav className={styles.panel} aria-labelledby="profile-links-title">
        <h2 id="profile-links-title" className={styles.panelTitle}>
          More of your space
        </h2>
        <ul className={styles.list}>
          <li>
            <Link href="/routine">My Routine</Link>
          </li>
          <li>
            <Link href="/account">Account and sign-in demos</Link>
          </li>
          <li>
            <Link href="/premium">Premium preview</Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
