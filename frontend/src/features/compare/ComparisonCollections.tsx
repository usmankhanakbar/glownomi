import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";
import { comparisonHref } from "@/data/comparisons";
import { curatedComparisons } from "@/data/fixtures/catalog";
import type { ProductDetail } from "@/data/repositories/products";
import { RecentComparisons } from "./RecentComparisons";
import styles from "./CompareLanding.module.css";

type Catalog = readonly ProductDetail[];

// The prototype's "Popular comparisons" cards (.cl-pair) for the curated examples, then this browser's recent ones.
export function ComparisonCollections({ catalog, viewing }: { catalog: Catalog; viewing?: { firstId: string; secondId: string } }) {
  const byId = new Map(catalog.map((detail) => [detail.product.id, detail]));
  const names = Object.fromEntries(catalog.map((d) => [d.product.id, d.product.name]));
  const curated = curatedComparisons.flatMap((c) => {
    const [first, second] = [byId.get(c.firstId), byId.get(c.secondId)];
    return first && second ? [{ ...c, first, second }] : [];
  });

  return (
    <div className={styles.collections}>
      <section aria-labelledby="popular-comparisons-title">
        <div className={styles.collectionHeading}>
          <div>
            <p className={styles.eyebrow}>A little inspiration</p>
            <h2 id="popular-comparisons-title">Popular comparisons</h2>
            <p>Explore a few example pairings to see how the tool works.</p>
          </div>
          <span>Curated examples</span>
        </div>
        <ul className={styles.pairs}>
          {curated.map(({ first, second, title }) => (
            <li key={`${first.product.id}/${second.product.id}`}>
              <article className={styles.pair}>
                <div className={styles.pairProducts}>
                  {[first, second].map((detail, index) => (
                    <div key={detail.product.id} style={{ order: index * 2 }}>
                      <ProductImage image={detail.product.image} productName={detail.product.name} brandName={detail.brand?.name} size="tile" />
                      <small>{detail.brand?.name}</small>
                      <strong>{detail.product.name}</strong>
                    </div>
                  ))}
                  <span className={styles.vs} style={{ order: 1 }} aria-hidden="true">
                    VS
                  </span>
                </div>
                <Link
                  href={comparisonHref(first.product.id, second.product.id)}
                  className={styles.pairLink}
                  aria-label={`View comparison: ${first.product.name} vs ${second.product.name}${title ? ` (${title})` : ""}`}
                  aria-current={
                    viewing && [viewing.firstId, viewing.secondId].sort().join() === [first.product.id, second.product.id].sort().join()
                      ? "page"
                      : undefined
                  }
                >
                  View comparison <span aria-hidden="true">↗</span>
                </Link>
              </article>
            </li>
          ))}
        </ul>
      </section>
      <RecentComparisons names={names} viewing={viewing} />
    </div>
  );
}
