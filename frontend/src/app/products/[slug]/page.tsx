import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MockBadge } from "@/components/ui/MockBadge";
import { ProductImage } from "@/components/ui/ProductImage";
import { Tabs } from "@/components/ui/Tabs";
import { productRepository } from "@/data/repositories/products";
import { serverApiOrigin } from "@/lib/api/config";
import { ProductIngredients } from "@/features/products/IngredientList";
import { ProductGallery } from "@/features/products/ProductGallery";
import { ProductIntro } from "@/features/products/ProductIntro";
import { ProductStickyBar } from "@/features/products/ProductStickyBar";
import styles from "./page.module.css";

type ProductPageProps = { params: Promise<{ slug: string }> };

const RELATED_COUNT = 4;

// The fictional examples are built ahead of time. With the API on, the catalog can hold thousands of scraped
// products, so their pages are rendered when first visited instead of at build time.
export async function generateStaticParams() {
  if (serverApiOrigin()) return [];
  const { items } = await productRepository.list();
  return items.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const detail = await productRepository.getDetail((await params).slug);
  return { title: detail ? detail.product.name : "Product not found" };
}

// Laid out like the prototype's product page (product-page.js): breadcrumb, notice, gallery and intro, tabs,
// then "Often compared with". The prototype's match score, retailer list and "What's inside" safety marks are left
// out on purpose (docs/09: no suitability, retailer or safety claims).
export default async function ProductPage({ params }: ProductPageProps) {
  const detail = await productRepository.getDetail((await params).slug);
  if (!detail) notFound();
  const { product, brand, category, concerns, ingredients } = detail;
  const partial = product.ingredients.completeness === "partial";
  const real = Boolean(product.source); // imported from Open Beauty Facts, not a fictional example
  const related = await productRepository.listSimilar(product.id, RELATED_COUNT);
  const images = product.image ? [product.image, ...(product.additionalImages ?? [])] : [];

  const panelHeading = (eyebrow: string, title: string) => (
    <>
      <p className={styles.panelEyebrow}>{eyebrow}</p>
      <h2 className={styles.panelTitle}>{title}</h2>
    </>
  );

  const overview = (
    <>
      {panelHeading("The short version", "Get to know this product.")}
      <dl className={styles.facts}>
        <div>
          <dt>Category</dt>
          <dd>{category?.name ?? "Not given"}</dd>
        </div>
        <div>
          <dt>Example skin types</dt>
          <dd>{product.skinTypes.map((type) => type[0].toUpperCase() + type.slice(1)).join(", ")}</dd>
        </div>
        <div>
          <dt>Ingredient list</dt>
          <dd>{partial ? (real ? "First ingredients listed" : "Partial example") : "Unavailable"}</dd>
        </div>
      </dl>
    </>
  );

  const benefits = (
    <>
      {panelHeading(real ? "From the label" : "Fictional formula", real ? "Label claims" : "Example benefits")}
      {product.mockBenefits.length > 0 ? (
        <ul className={styles.list}>
          {product.mockBenefits.map((benefit) => (
            <li key={benefit}>{benefit}</li>
          ))}
        </ul>
      ) : (
        <p>{real ? "No label claims are recorded for this product." : "No example benefits are listed for this product."}</p>
      )}
      <p className={styles.note}>
        {real ? "Labels as recorded by Open Beauty Facts, not results or GlowNomi claims." : "Fictional descriptions of texture and use, not results or claims."}
      </p>
    </>
  );

  const concernPanel = (
    <>
      {panelHeading(real ? "Matched from ingredients" : "Example tagging", "Concerns")}
      {concerns.length > 0 ? (
        <ul className={styles.list}>
          {concerns.map((concern) => (
            <li key={concern.id}>{concern.label}</li>
          ))}
        </ul>
      ) : (
        <p>{real ? "No concerns could be matched from this product’s ingredients and labels." : "No example concerns are tagged."}</p>
      )}
      <p className={styles.note}>
        {real
          ? "Matched by keywords in its ingredients and labels. It isn’t a suitability or safety assessment."
          : "Example tagging only. It isn’t a suitability or safety assessment."}
      </p>
    </>
  );

  const reviews = (
    <>
      {panelHeading("What people say", "Reviews")}
      {real ? (
        <div className={styles.preview}>
          <p>GlowNomi doesn’t host reviews. To see what people say about {product.name}:</p>
          <ul className={styles.list}>
            <li>
              <a
                href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${brand?.name ?? ""} ${product.name} review`.trim())}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Watch video reviews on YouTube ↗
              </a>
            </li>
            {product.source ? (
              <li>
                <a href={product.source.url} target="_blank" rel="noopener noreferrer">
                  See its {product.source.name} page ↗
                </a>
              </li>
            ) : null}
            <li>Ask GlowNomi AI about it: store ratings for matching products appear under Review insights.</li>
          </ul>
        </div>
      ) : (
        <div className={styles.preview}>
          <MockBadge>Preview only</MockBadge>
          <p>Reviews aren’t connected in this prototype, so no reviews are shown.</p>
        </div>
      )}
    </>
  );

  return (
    <div className={styles.page}>
      <nav aria-label="Breadcrumb" className={styles.crumb}>
        <Link href="/#results">Discovery</Link>
        <span aria-hidden="true">/</span>
        <span>{category?.name ?? "Products"}</span>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{product.name}</span>
      </nav>
      <p className={styles.alert}>
        <span aria-hidden="true">✳</span>{" "}
        {product.source
          ? `Real product. Details and photo from ${product.source.name}; concerns and skin types are matched from its ingredients and labels, not tested.`
          : "Prototype: fictional products, example information and prices. No live offers or analysis."}
      </p>
      <ProductStickyBar
        name={product.name}
        brandName={brand?.name}
        tone={product.image?.tone}
        rating={product.rating ? { value: product.rating.value, count: product.rating.count } : null}
        price={product.price?.amount ?? null}
      />

      <section className={styles.hero}>
        <div>
          <ProductGallery images={images} productName={product.name} brandName={brand?.name} />
          <p className={styles.note}>
            {product.image?.kind === "photo"
              ? `Photo: ${product.source?.name ?? "product source"} (CC BY-SA)`
              : "Illustrative imagery · Product videos will appear here when available."}
          </p>
        </div>
        <div className={styles.intro}>
          <ProductIntro
            productId={product.id}
            name={product.name}
            brandName={brand?.name}
            categoryName={category?.name}
            summary={product.summary}
            rating={product.rating ? { value: product.rating.value, count: product.rating.count } : null}
            price={product.price?.amount ?? null}
            source={product.source}
          />
          <Tabs
            label="Product details"
            classNames={{ row: styles.tabRow, list: styles.tabList, tab: styles.tab, panel: styles.tabPanel }}
            aside={
              <div className={styles.links}>
                <Link href={`/compare?first=${encodeURIComponent(product.id)}`} aria-label="Compare with another product">
                  <span aria-hidden="true">⇄</span> Compare
                </Link>
                <Link href="/tools/alternatives">
                  <span aria-hidden="true">✧</span> Find alternatives
                </Link>
              </div>
            }
            tabs={[
              { id: "overview", label: "Overview", content: overview },
              {
                id: "ingredients",
                label: "Ingredients",
                content: (
                  <>
                    {panelHeading(real ? "From the label" : "Fictional formula", "Ingredients list")}
                    <ProductIngredients detail={{ product, ingredients }} />
                  </>
                ),
              },
              { id: "benefits", label: "Benefits", content: benefits },
              { id: "concerns", label: "Concerns", content: concernPanel },
              { id: "reviews", label: "Reviews", content: reviews },
            ]}
          />
          <p className={styles.footnote}>
            {real ? "Compare it with other products in the catalog." : "Comparison uses example products."} Saved products remain in
            this browser.
          </p>
        </div>
      </section>

      <section className={styles.related} aria-labelledby="related-heading">
        <p className={styles.panelEyebrow}>Discover more</p>
        <h2 id="related-heading">Often compared with</h2>
        <p className={styles.relatedNote}>
          {related.length > 0
            ? `Similar products in the catalog: same category first, then shared concerns, skin types and ingredients.`
            : "No other products in the catalog yet."}
        </p>
        <ul className={styles.relatedGrid}>
          {related.map((other) => (
            <li key={other.product.id}>
              <article>
                <ProductImage image={other.product.image} productName={other.product.name} brandName={other.brand?.name} size="tile" />
                <small>{other.brand?.name}</small>
                <b>{other.product.name}</b>
                <Link
                  href={`/compare/${product.id}/${other.product.id}`}
                  aria-label={`Compare ${product.name} with ${other.product.name}`}
                >
                  Compare
                </Link>
              </article>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
