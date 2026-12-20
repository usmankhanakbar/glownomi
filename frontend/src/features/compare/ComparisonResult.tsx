import Link from "next/link";
import type { ReactNode } from "react";
import buttonStyles from "@/components/ui/Button.module.css";
import { MockBadge } from "@/components/ui/MockBadge";
import { ProductImage } from "@/components/ui/ProductImage";
import { Tabs } from "@/components/ui/Tabs";
import { comparisonHref, similarComparisons, type ComparisonView } from "@/data/comparisons";
import { curatedComparisons } from "@/data/fixtures/catalog";
import type { ProductDetail } from "@/data/repositories/products";
import { ProductIngredients } from "@/features/products/IngredientList";
import { formatPrice } from "@/lib/format";
import { CompareCompact } from "./CompareCompact";
import { ComparisonLinks } from "./ComparisonLinks";
import styles from "./Compare.module.css";
import result from "./CompareResult.module.css";

type Pair = readonly [ProductDetail, ProductDetail];
type Catalog = readonly ProductDetail[];

const namesOf = (catalog: Catalog) => Object.fromEntries(catalog.map((d) => [d.product.id, d.product.name]));
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
const ratingText = (d: ProductDetail) =>
  d.product.rating ? `${d.product.rating.value.toFixed(1)} out of 5 from ${d.product.rating.count} ratings` : "No ratings";
const priceText = (d: ProductDetail) => (d.product.price ? `${formatPrice(d.product.price.amount)} USD` : "Price not available");
const buttonLink = `${buttonStyles.button} ${buttonStyles.primary} ${styles.buttonLink}`;
const PRODUCTS_ID = "compare-products";

// Every value comes from the same catalog records as the product pages.
const GLANCE: readonly [string, (d: ProductDetail) => ReactNode][] = [
  ["Brand", (d) => d.brand?.name ?? "Not given"],
  ["Category", (d) => d.category?.name ?? "Not given"],
  ["Example price", (d) => (d.product.price ? formatPrice(d.product.price.amount) : "Not available")],
  ["Fictional rating", ratingText],
  ["Example skin types", (d) => d.product.skinTypes.map(capitalize).join(", ")],
  ["Concern tags", (d) => d.concerns.map((c) => c.label).join(", ") || "None tagged"],
  [
    "Ingredient list",
    (d) => (d.product.ingredients.completeness === "partial" ? `Partial example, ${d.ingredients.length} listed` : "Unavailable"),
  ],
];

// Laid out like the prototype's comparison page (comparison-page.js). Its "Formula and ethical attributes" ticks and
// "View example retailers" buttons are left out on purpose (docs/09: no safety claims or retailer links).
export function ComparisonResult({ first, second, catalog }: { first: ProductDetail; second: ProductDetail; catalog: Catalog }) {
  const pair: Pair = [first, second];
  const title = `${first.product.name} vs ${second.product.name}`;
  const tabs = [
    { id: "glance", label: "At a glance", content: <AtAGlance pair={pair} /> },
    { id: "ingredients", label: "Ingredients", content: <IngredientsPanel pair={pair} /> },
    { id: "benefits", label: "Benefits", content: <ListPanel pair={pair} kind="benefits" /> },
    { id: "concerns", label: "Concerns", content: <ListPanel pair={pair} kind="concerns" /> },
    { id: "reviews", label: "Reviews", content: <PreviewPanel pair={pair} kind="reviews" /> },
    { id: "retailers", label: "Retailer preview", content: <PreviewPanel pair={pair} kind="retailers" /> },
    { id: "alternatives", label: "Alternatives", content: <AlternativesPanel pair={pair} catalog={catalog} /> },
    { id: "similar", label: "Similar comparisons", content: <SimilarPanel pair={pair} catalog={catalog} /> },
  ];
  const change = `/compare?first=${encodeURIComponent(first.product.id)}&second=${encodeURIComponent(second.product.id)}`;
  const summary = (d: ProductDetail) => ({
    name: d.product.name,
    brand: d.brand?.name,
    tone: d.product.image?.tone,
    details: [
      d.product.rating ? `★ ${d.product.rating.value.toFixed(1)} · ${d.product.rating.count} example ratings` : "No example ratings",
      `${priceText(d)} · example`,
    ],
  });

  return (
    <>
      <Link href={`/products/${first.product.slug}`} className={result.back}>
        ← Back to {first.product.name}
      </Link>
      <nav aria-label="Breadcrumb" className={result.crumb}>
        <Link href="/compare">Comparisons</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{title}</span>
        <Link href={change} className={result.change}>
          Change products
        </Link>
      </nav>
      <h1 className={result.srOnly}>{title}</h1>
      <p className={result.alert}>
        <span aria-hidden="true">✳</span> Prototype comparison using fictional products and incomplete ingredient lists.
        Prices are examples; no suitability or safety assessment is available.
      </p>
      <div id={PRODUCTS_ID} className={result.products}>
        {pair.map((d) => (
          <article key={d.product.id} className={result.product} aria-label={d.product.name}>
            <ProductImage image={d.product.image} productName={d.product.name} brandName={d.brand?.name} />
            <div className={result.copy}>
              <p className={result.brand}>{d.brand?.name}</p>
              <h2>{d.product.name}</h2>
              <p className={result.region}>Region: US · example</p>
              <p className={result.price}>{priceText(d)}</p>
              <p className={result.summary}>{d.product.summary}</p>
              <p className={result.stat}>
                {d.product.rating ? `★ ${d.product.rating.value.toFixed(1)} · ${d.product.rating.count} example ratings` : "No example ratings"}
              </p>
              <Link href={`/products/${d.product.slug}`} aria-label={`View product: ${d.product.name}`}>
                View product <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </article>
        ))}
        <span className={result.versus} aria-hidden="true">
          VS
        </span>
      </div>
      <Tabs
        label="Comparison details"
        tabs={tabs}
        classNames={{ row: result.sticky, list: result.nav, tab: result.tab, panel: result.panel }}
        aside={<CompareCompact products={[summary(first), summary(second)]} cardId={PRODUCTS_ID} />}
      />
      <div className={result.bottom}>
        <h2>Keep exploring.</h2>
        {pair.map((d) => (
          <Link key={d.product.id} href={`/products/${d.product.slug}`}>
            View {d.product.name} <span aria-hidden="true">↗</span>
          </Link>
        ))}
      </div>
    </>
  );
}

// One column per product, stacked on narrow screens.
function Columns({ pair, children }: { pair: Pair; children: (d: ProductDetail) => ReactNode }) {
  return (
    <div className={styles.columns}>
      {pair.map((d) => (
        <section key={d.product.id} aria-label={d.product.name}>
          <h3>{d.product.name}</h3>
          {children(d)}
        </section>
      ))}
    </div>
  );
}

// The prototype's two-column "glance" card: each cell shows its row label above the value.
function AtAGlance({ pair }: { pair: Pair }) {
  return (
    <section aria-labelledby="glance-title">
      <p className={result.eyebrow}>The essentials</p>
      <h2 id="glance-title" className={result.sectionTitle}>
        At a glance
      </h2>
      <p className={result.sectionLead}>Two-column comparison · fictional data. Every value is an example.</p>
      <table className={result.glance}>
        <caption className={result.srOnly}>Example details side by side. Every value is fictional.</caption>
        <thead>
          <tr>
            {pair.map((d) => (
              <th key={d.product.id} scope="col">
                {d.product.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {GLANCE.map(([label, value]) => (
            <tr key={label}>
              {pair.map((d) => (
                <td key={d.product.id}>
                  <small>{label}</small>
                  {value(d)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function IngredientsPanel({ pair }: { pair: Pair }) {
  const [a, b] = pair;
  const shared = a.ingredients.filter((i) => b.ingredients.some((j) => j.id === i.id)).map((i) => i.name);
  const comparable = pair.every((d) => d.product.ingredients.completeness === "partial");
  const summary = !comparable
    ? "At least one ingredient list is unavailable, so the lists can’t be compared."
    : shared.length > 0
      ? `Both partial lists include ${shared.join(", ")}. Partial lists can’t show everything a product contains.`
      : "The two partial lists have no ingredient in common. Partial lists can’t show everything a product contains.";
  return (
    <>
      <Columns pair={pair}>{(d) => <ProductIngredients detail={d} />}</Columns>
      <p className={styles.note}>{summary}</p>
    </>
  );
}

function ListPanel({ pair, kind }: { pair: Pair; kind: "benefits" | "concerns" }) {
  const items = (d: ProductDetail) => (kind === "benefits" ? [...d.product.mockBenefits] : d.concerns.map((c) => c.label));
  return (
    <>
      <Columns pair={pair}>
        {(d) =>
          items(d).length > 0 ? (
            <ul className={styles.list}>
              {items(d).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : (
            <p>{kind === "benefits" ? "No example benefits are listed." : "No example concerns are tagged."}</p>
          )
        }
      </Columns>
      <p className={styles.note}>
        {kind === "benefits"
          ? "Fictional descriptions of texture and use, not results or claims."
          : "Example tagging only. It isn’t a suitability or safety assessment."}
      </p>
    </>
  );
}

function PreviewPanel({ pair, kind }: { pair: Pair; kind: "reviews" | "retailers" }) {
  const price = (d: ProductDetail) => (d.product.price ? `Example price: ${formatPrice(d.product.price.amount)}` : "No example price");
  return (
    <>
      <MockBadge>Preview only</MockBadge>
      <p>
        {kind === "reviews"
          ? "Reviews aren’t connected in this prototype, so no reviews are shown for either product."
          : "No retailers are connected, so there are no store links, stock levels or live prices. Nothing can be bought here."}
      </p>
      <Columns pair={pair}>{(d) => <p>{kind === "reviews" ? `Fictional rating: ${ratingText(d)}` : price(d)}</p>}</Columns>
    </>
  );
}

function AlternativesPanel({ pair, catalog }: { pair: Pair; catalog: Catalog }) {
  const ids = pair.map((d) => d.product.id);
  return (
    <>
      <p className={styles.note}>Other example products in the same category. They aren’t recommendations.</p>
      <Columns pair={pair}>
        {(d) => {
          const others = catalog.filter((o) => o.product.categoryId === d.product.categoryId && !ids.includes(o.product.id));
          if (others.length === 0) return <p>No other example {(d.category?.name ?? "product").toLowerCase()} is in the catalog.</p>;
          return (
            <ul className={styles.links}>
              {others.map(({ product }) => (
                <li key={product.id}>
                  <Link href={`/products/${product.slug}`}>{product.name}</Link>
                  <Link href={comparisonHref(d.product.id, product.id)} className={styles.small}>
                    Compare {product.name} with {d.product.name}
                  </Link>
                </li>
              ))}
            </ul>
          );
        }}
      </Columns>
    </>
  );
}

function SimilarPanel({ pair, catalog }: { pair: Pair; catalog: Catalog }) {
  const similar = similarComparisons(curatedComparisons, catalog, pair[0], pair[1]);
  if (similar.length === 0) return <p>No similar example comparisons yet.</p>;
  return <ComparisonLinks pairs={similar} names={namesOf(catalog)} />;
}

// Shown for a link with the same product twice or an id that isn't in the catalog, with a way back to the picker.
export function ComparisonRecovery({ view }: { view: Exclude<ComparisonView, { state: "ok" }> }) {
  const keep = view.state === "same" ? view.product : view.known[0];
  const quoted = (id: string) => `“${id.length > 40 ? `${id.slice(0, 40)}…` : id}”`;
  return (
    <header className={styles.header}>
      <p className={styles.eyebrow}>Compare Products</p>
      <h1 className={styles.title}>These products can’t be compared</h1>
      <p>
        {view.state === "same"
          ? `Both choices are ${view.product.product.name}. Choose a different product to compare it with.`
          : `We couldn’t find ${view.unknownIds.length === 1 ? "an example product" : "example products"} with the ID ${view.unknownIds.map(quoted).join(" or ")}. The link may be incomplete, or the product isn’t in the example catalog.`}
      </p>
      <p>
        <Link href={keep ? `/compare?first=${encodeURIComponent(keep.product.id)}` : "/compare"} className={buttonLink}>
          {keep ? `Choose a product to compare with ${keep.product.name}` : "Choose two products to compare"}
        </Link>
      </p>
    </header>
  );
}
