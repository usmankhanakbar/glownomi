import type { Metadata } from "next";
import Link from "next/link";
import buttonStyles from "@/components/ui/Button.module.css";
import { ENTITLEMENTS, PLANS } from "@/data/premium";
import styles from "@/components/layout/Page.module.css";

export const metadata: Metadata = { title: "Premium (preview)" };

export default function PremiumPage() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Premium preview</p>
        <h1 className={styles.title}>GlowNomi Premium</h1>
        <p className={styles.lede}>
          A first look at what Premium could include. Prices, limits and some features are still being decided.
        </p>
        <p className={styles.notice}>
          <strong>Preview only.</strong> Nothing can be bought or activated, and every feature in this prototype stays
          open to everyone.
        </p>
      </header>

      <ul className={styles.cards}>
        {PLANS.map((plan) => (
          <li key={plan.id} className={styles.panel}>
            <h2 className={styles.panelTitle}>{plan.name}</h2>
            <p className={styles.status}>{plan.price}</p>
            <p>{plan.summary}</p>
          </li>
        ))}
      </ul>

      <table className={styles.table}>
        <caption>What each plan could include. Anything marked TBD is still to be decided.</caption>
        <thead>
          <tr>
            <th scope="col">Feature</th>
            <th scope="col">Free</th>
            <th scope="col">Premium</th>
          </tr>
        </thead>
        <tbody>
          {ENTITLEMENTS.map((row) => (
            <tr key={row.feature}>
              <th scope="row">{row.feature}</th>
              <td>{row.free}</td>
              <td>{row.premium}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p>
        <Link href="/premium/checkout" className={`${buttonStyles.button} ${buttonStyles.primary} ${styles.buttonLink}`}>
          Preview checkout
        </Link>
      </p>
    </div>
  );
}
