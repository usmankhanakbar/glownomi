import styles from "./MockBadge.module.css";

// Marks fictional example data (prices, ratings, ingredient lists) so it can't be mistaken for real information.
export function MockBadge({ children = "Fictional example" }: { children?: string }) {
  return <span className={styles.badge}>{children}</span>;
}
