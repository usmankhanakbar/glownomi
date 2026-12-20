import Link from "next/link";
import { comparisonHref, samePair } from "@/data/comparisons";
import styles from "./Compare.module.css";

type Pair = { firstId: string; secondId: string; title?: string };

// Links to comparisons in the order given; the comparison on screen is marked as the current page.
export function ComparisonLinks({ pairs, names, viewing }: { pairs: readonly Pair[]; names: Record<string, string>; viewing?: Pair }) {
  return (
    <ul className={styles.links}>
      {pairs.map((pair) => (
        <li key={`${pair.firstId}/${pair.secondId}`}>
          <Link
            href={comparisonHref(pair.firstId, pair.secondId)}
            aria-current={viewing && samePair(pair, viewing.firstId, viewing.secondId) ? "page" : undefined}
          >
            {names[pair.firstId]} vs {names[pair.secondId]}
          </Link>
          {pair.title ? <span className={styles.small}>{pair.title}</span> : null}
        </li>
      ))}
    </ul>
  );
}
