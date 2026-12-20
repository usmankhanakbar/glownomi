import type { ProductDetail } from "@/data/repositories/products";
import styles from "./Shelves.module.css";

// The prototype's shelf art (.sh-art, .sh-pack): the product's colour with a small cream pack. Decorative only;
// the product's name is always given as text next to it.
export function ShelfArt({ detail }: { detail?: ProductDetail | null }) {
  const tone = detail?.product.image?.tone;
  return (
    <span className={styles.art} style={tone ? { background: tone } : undefined} aria-hidden="true">
      {detail ? (
        <span className={styles.pack}>
          {detail.brand ? <small>{detail.brand.name}</small> : null}
          <strong>{detail.product.name}</strong>
          <i>✳</i>
        </span>
      ) : null}
    </span>
  );
}
