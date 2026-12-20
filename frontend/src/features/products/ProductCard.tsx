import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";
import type { ProductDetail } from "@/data/repositories/products";
import { formatPrice } from "@/lib/format";
import styles from "./ProductCard.module.css";

// The prototype's Finder result card (finder.js .finder-product).
export function ProductCard({ detail }: { detail: ProductDetail }) {
  const { product, brand, category } = detail;
  return (
    <article className={styles.card}>
      <ProductImage image={product.image} productName={product.name} brandName={brand?.name} />
      <div className={styles.body}>
        <p className={styles.eyebrow}>{[brand?.name, category?.name].filter(Boolean).join(" · ")}</p>
        <h3 className={styles.name}>{product.name}</h3>
        <p className={styles.summary}>{product.summary}</p>
        <div className={styles.bottom}>
          <span>
            {product.source ? "Price" : "Example price"}
            <b>{product.price ? formatPrice(product.price.amount) : product.source ? "See retailers" : "Not available"}</b>
          </span>
          <Link href={`/products/${product.slug}`} className={styles.link} aria-label={`View details for ${product.name}`}>
            View details
          </Link>
        </div>
      </div>
    </article>
  );
}
