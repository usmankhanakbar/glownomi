import Link from "next/link";
import type { Shelf } from "@/data/shelves";
import styles from "./Shelves.module.css";

export const countLabel = (count: number) => `${count} product${count === 1 ? "" : "s"}`;

export function ShelfCards({ shelves }: { shelves: Shelf[] }) {
  return (
    <ul className={styles.cards}>
      {shelves.map((shelf) => (
        <li key={shelf.id} className={styles.card}>
          <h3 className={styles.cardTitle}>
            <Link href={`/shelves/${shelf.id}`} className={styles.cardLink}>
              {shelf.name}
            </Link>
          </h3>
          <p className={styles.count}>{countLabel(shelf.items.length)}</p>
          {shelf.description ? <p className={styles.small}>{shelf.description}</p> : null}
        </li>
      ))}
    </ul>
  );
}
