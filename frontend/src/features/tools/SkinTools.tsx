"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { MockBadge } from "@/components/ui/MockBadge";
import { TextField } from "@/components/ui/TextField";
import { comparisonHref } from "@/data/comparisons";
import type { ProductDetail } from "@/data/repositories/products";
import { alternativesTo, flagProducts, ingredientsIn, productsListing, type FlagResult } from "@/data/tools";
import type { Ingredient } from "@/data/types";
import { useBeautyProfile } from "@/features/account/BeautyPreferences";
import styles from "@/components/layout/Page.module.css";

// Illustrative tools over the example catalog. They describe partial example lists, never a person's skin.

type Catalog = { catalog: ProductDetail[] };

const names = (items: readonly ProductDetail[]) => items.map((d) => d.product.name).join(", ");

function ProductLinks({ items }: { items: readonly ProductDetail[] }) {
  return (
    <ul className={styles.list}>
      {items.map(({ product }) => (
        <li key={product.id}>
          <Link href={`/products/${product.slug}`}>{product.name}</Link>
        </li>
      ))}
    </ul>
  );
}

export function IngredientExplorer({ catalog }: Catalog) {
  const ingredients = ingredientsIn(catalog);
  const [query, setQuery] = useState("");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const shown = ingredients.filter((i) => i.name.toLowerCase().includes(query.trim().toLowerCase()));
  const chosen = ingredients.find((i) => i.id === chosenId);
  return (
    <div className={styles.stack}>
      <TextField type="search" label="Search example ingredients" value={query} onChange={(e) => setQuery(e.target.value)} />
      {shown.length > 0 ? (
        <ul className={`${styles.chips} ${styles.plainList}`} aria-label="Example ingredients">
          {shown.map((i) => (
            <li key={i.id}>
              <Button variant="secondary" aria-pressed={i.id === chosenId} onClick={() => setChosenId(i.id)}>
                {i.name}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p>No example ingredient matches “{query.trim()}”.</p>
      )}
      {chosen ? (
        <IngredientResult ingredient={chosen} catalog={catalog} />
      ) : (
        <p className={styles.small}>Choose an ingredient to see which example products list it.</p>
      )}
    </div>
  );
}

function IngredientResult({ ingredient, catalog }: { ingredient: Ingredient; catalog: ProductDetail[] }) {
  const { listed, unchecked } = productsListing(catalog, ingredient.id);
  return (
    <section className={styles.panel} aria-labelledby="ingredient-result-title">
      <p>
        <MockBadge>Illustrative result</MockBadge>
      </p>
      <h2 id="ingredient-result-title" className={styles.panelTitle}>
        {ingredient.name}
      </h2>
      {ingredient.mockRole ? <p>Example role: {ingredient.mockRole}.</p> : null}
      <p>
        Listed by {listed.length} example {listed.length === 1 ? "product" : "products"}:
      </p>
      <ProductLinks items={listed} />
      {unchecked.length > 0 ? <p className={styles.small}>Can’t check {names(unchecked)}: ingredient list unavailable.</p> : null}
      <p className={styles.small}>
        These are partial example lists, so a product that isn’t listed here may still contain {ingredient.name}.
        Educational information only, not advice about your skin.
      </p>
    </section>
  );
}

export function AlternativesTool({ catalog }: Catalog) {
  const id = useId();
  const [productId, setProductId] = useState("");
  const chosen = catalog.find((d) => d.product.id === productId);
  return (
    <div className={styles.stack}>
      <div className={styles.field}>
        <label htmlFor={id}>Product</label>
        <select id={id} value={productId} onChange={(e) => setProductId(e.target.value)}>
          <option value="">Choose a product</option>
          {catalog.map(({ product }) => (
            <option key={product.id} value={product.id}>
              {product.name}
            </option>
          ))}
        </select>
      </div>
      {chosen ? (
        <AlternativesResult chosen={chosen} catalog={catalog} />
      ) : (
        <p className={styles.small}>Choose a product to see other example products like it.</p>
      )}
    </div>
  );
}

function AlternativesResult({ chosen, catalog }: { chosen: ProductDetail; catalog: ProductDetail[] }) {
  const { sameCategory, sharedTags } = alternativesTo(catalog, chosen.product.id);
  const kind = (chosen.category?.name ?? "product").toLowerCase();
  return (
    <section className={styles.panel} aria-labelledby="alternatives-title">
      <p>
        <MockBadge>Illustrative result</MockBadge>
      </p>
      <h2 id="alternatives-title" className={styles.panelTitle}>
        Alternatives to {chosen.product.name}
      </h2>
      <h3>Other example {kind}s</h3>
      {sameCategory.length > 0 ? <AlternativeList items={sameCategory} chosen={chosen} /> : <p>No other example {kind} is in the catalog.</p>}
      <h3>Sharing an example concern tag</h3>
      {sharedTags.length > 0 ? <AlternativeList items={sharedTags} chosen={chosen} /> : <p>No product in another category shares its tags.</p>}
      <p className={styles.small}>Matched only by category and example tags. These aren’t recommendations or judgments about suitability.</p>
    </section>
  );
}

function AlternativeList({ items, chosen }: { items: readonly ProductDetail[]; chosen: ProductDetail }) {
  return (
    <ul className={styles.list}>
      {items.map(({ product }) => (
        <li key={product.id}>
          <Link href={`/products/${product.slug}`}>{product.name}</Link>
          {" · "}
          <Link href={comparisonHref(chosen.product.id, product.id)}>
            Compare {product.name} with {chosen.product.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function FlagsTool({ catalog }: Catalog) {
  const ingredients = ingredientsIn(catalog);
  const profile = useBeautyProfile();
  const [chosen, setChosen] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const saved = profile.state === "ready" ? profile.profile.avoid : [];

  function toggle(id: string) {
    setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  }

  function applySaved() {
    if (saved.length === 0) return setNote("You haven’t saved any ingredients to avoid. You can choose them on your Account page.");
    setChosen(saved);
    setNote(`Using the ${saved.length} ${saved.length === 1 ? "ingredient" : "ingredients"} saved in your preferences.`);
  }

  return (
    <div className={styles.stack}>
      <IngredientChoices ingredients={ingredients} chosen={chosen} onToggle={toggle} />
      <div className={styles.row}>
        <Button variant="secondary" disabled={profile.state !== "ready"} onClick={applySaved}>
          Use my saved list
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setChosen([]);
            setNote("");
          }}
        >
          Clear choices
        </Button>
      </div>
      <p role="status" className={styles.small}>
        {note}
      </p>
      {chosen.length > 0 ? (
        <FlagResults result={flagProducts(catalog, chosen)} />
      ) : (
        <p className={styles.small}>Choose at least one ingredient to check the example lists.</p>
      )}
    </div>
  );
}

type ChoicesProps = { ingredients: readonly Ingredient[]; chosen: readonly string[]; onToggle: (id: string) => void };

function IngredientChoices({ ingredients, chosen, onToggle }: ChoicesProps) {
  return (
    <fieldset className={styles.fieldset}>
      <legend>Ingredients to look out for</legend>
      <div className={styles.chips}>
        {ingredients.map((i) => (
          <label key={i.id} className={styles.chip}>
            <input type="checkbox" checked={chosen.includes(i.id)} onChange={() => onToggle(i.id)} />
            {i.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function FlagResults({ result }: { result: FlagResult }) {
  return (
    <section className={styles.panel} aria-labelledby="flags-title">
      <p>
        <MockBadge>Illustrative label check</MockBadge>
      </p>
      <h2 id="flags-title" className={styles.panelTitle}>
        What the example lists say
      </h2>
      <h3>Mentions a chosen ingredient ({result.flagged.length})</h3>
      {result.flagged.length > 0 ? (
        <ul className={styles.list}>
          {result.flagged.map(({ detail, matches }) => (
            <li key={detail.product.id}>
              <Link href={`/products/${detail.product.slug}`}>{detail.product.name}</Link>: lists {matches.join(", ")}
            </li>
          ))}
        </ul>
      ) : (
        <p>None of the example lists mention them.</p>
      )}
      <h3>Doesn’t mention them in its partial list ({result.noMention.length})</h3>
      <ProductLinks items={result.noMention} />
      {result.unchecked.length > 0 ? (
        <p>
          Can’t check ({result.unchecked.length}): {names(result.unchecked)}, because the ingredient list is unavailable.
        </p>
      ) : null}
      <p className={styles.small}>
        Partial example lists can’t show that a product is free of an ingredient. This isn’t a safety, allergy or
        suitability check.
      </p>
    </section>
  );
}
