"use client";

import { useState } from "react";
import { Drawer } from "@/components/ui/Drawer";
import type { ProductDetail } from "@/data/repositories/products";
import type { Ingredient } from "@/data/types";
import styles from "./IngredientList.module.css";

// The one ingredient panel for a product, used by its detail page and by comparisons so they always agree.
export function ProductIngredients({ detail }: { detail: Pick<ProductDetail, "product" | "ingredients"> }) {
  const source = detail.product.source; // set for real, imported products
  if (detail.product.ingredients.completeness === "unknown") {
    return (
      <p className={styles.intro}>
        <strong>Ingredient information is unavailable</strong> for this {source ? "product" : "example product"}.
      </p>
    );
  }
  return (
    <>
      <p className={styles.intro}>
        {source ? (
          <>
            <strong>First ingredients, from {source.name}.</strong> This is the start of the list as recorded there, not the
            complete formula; check the package for the full list. Choose an ingredient for details.
          </>
        ) : (
          <>
            <strong>Partial example list.</strong> It isn’t a complete formula, so a missing ingredient doesn’t mean it
            isn’t in a real product. Choose an ingredient for details.
          </>
        )}
      </p>
      <IngredientList ingredients={detail.ingredients} productName={detail.product.name} source={source} />
    </>
  );
}

// Rows like the prototype's .pdp-ing-row, without its coloured safety tones (docs/09: no colour tones or safety scale).
type IngredientListProps = { ingredients: Ingredient[]; productName: string; source?: { name: string; url: string } };

export function IngredientList({ ingredients, productName, source }: IngredientListProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const selected = ingredients.find((ingredient) => ingredient.id === openId) ?? null;

  return (
    <>
      <ul className={styles.list}>
        {ingredients.map((ingredient) => (
          <li key={ingredient.id}>
            <button
              type="button"
              className={styles.item}
              aria-haspopup="dialog"
              onClick={(event) => {
                event.currentTarget.focus(); // Safari doesn't focus a clicked button; the drawer returns focus here on close
                setOpenId(ingredient.id);
              }}
            >
              <span className={styles.dot} aria-hidden="true">
                ●
              </span>
              <span>
                <b className={styles.name}>{ingredient.name}</b>
                {ingredient.mockRole ? (
                  <small className={styles.role}>
                    {source ? "Role" : "Example role"}: {ingredient.mockRole}
                  </small>
                ) : null}
              </span>
              <span className={styles.more} aria-hidden="true">
                ›
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Drawer
        open={selected !== null}
        title={selected?.name ?? ""}
        eyebrow={source ? `Ingredient · from ${source.name}` : "Fictional ingredient example"}
        onClose={() => setOpenId(null)}
      >
        {selected ? (
          <>
            <p className={styles.notice}>
              {source
                ? "Listed on this product’s ingredient list. This is information, not an assessment of safety or suitability."
                : "This is example content for the prototype. Roles and details are not verified and do not indicate safety or suitability."}
            </p>
            <h3 className={styles.heading}>At a glance</h3>
            <div className={styles.spec}>
              <b>Example role</b>
              <span>{selected.mockRole ?? "Not given"}</span>
            </div>
            <div className={styles.spec}>
              <b>Formula source</b>
              <span>
                {source ? (
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {source.name}
                  </a>
                ) : (
                  "Fictional example"
                )}
              </span>
            </div>
            <div className={styles.spec}>
              <b>Concentration</b>
              <span>Not available</span>
            </div>
            <h3 className={styles.heading}>Ingredient information</h3>
            <p>
              {selected.mockRole ? `Example role: ${selected.mockRole}. ` : null}
              {source
                ? `Listed among the first ingredients of ${productName}. It isn’t a complete description, a safety assessment or advice about your skin.`
                : `Listed in the partial example ingredient list for ${productName}. This is educational, fictional information. It isn’t a complete description, a safety assessment or advice about your skin.`}
            </p>
            <h3 className={styles.heading}>Personal preferences</h3>
            <p>Personal ingredient preferences and matching are not connected in this preview.</p>
            <h3 className={styles.heading}>What to check</h3>
            <p>
              Ingredient lists vary by product and market. Refer to the actual package and supplier information when
              reviewing a real product.
            </p>
            <h3 className={styles.heading}>Sources</h3>
            <p>Source links and review dates will appear here when verified information is available.</p>
          </>
        ) : null}
      </Drawer>
    </>
  );
}
