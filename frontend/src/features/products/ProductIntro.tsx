"use client";

import { useEffect, useId, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { AddToRoutine } from "@/features/routine/AddToRoutine";
import { SaveToShelf } from "@/features/shelves/SaveToShelf";
import { formatPrice } from "@/lib/format";
import { PRODUCT_DIALOG_EVENT, type ProductDialog } from "./ProductStickyBar";
import styles from "./ProductIntro.module.css";

type ProductIntroProps = {
  productId: string;
  name: string;
  brandName?: string;
  categoryName?: string;
  summary: string;
  rating: { value: number; count: number } | null;
  price: number | null;
  source?: { name: string; url: string }; // set for real, imported products
};

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className={styles.close} aria-label="Close" onClick={onClick}>
      ×
    </button>
  );
}

// The prototype's product intro (.pd-intro): eyebrow, title with Save and Share, rating, description, meta and actions.
export function ProductIntro({ productId, name, brandName, categoryName, summary, rating, price, source }: ProductIntroProps) {
  const real = Boolean(source);
  const [dialog, setDialog] = useState<"save" | "routine" | null>(null);
  const [shareStatus, setShareStatus] = useState("");
  const saveTitle = useId();
  const routineTitle = useId();
  const close = () => setDialog(null);

  // The sticky product bar asks for the same dialogs.
  useEffect(() => {
    const openFromBar = (event: Event) => setDialog((event as CustomEvent<ProductDialog>).detail);
    window.addEventListener(PRODUCT_DIALOG_EVENT, openFromBar);
    return () => window.removeEventListener(PRODUCT_DIALOG_EVENT, openFromBar);
  }, []);
  const products = [{ id: productId, name }];

  async function share() {
    const href = window.location.href;
    try {
      await navigator.clipboard.writeText(href);
      setShareStatus("Link copied. It opens this example product page.");
    } catch {
      setShareStatus(`Copy this link: ${href}`);
    }
  }

  return (
    <>
      <p className={styles.eyebrow}>
        {brandName}
        {brandName && categoryName ? <span aria-hidden="true"> / </span> : null}
        {categoryName}
      </p>
      <div className={styles.titleRow}>
        <h1>{name}</h1>
        <div className={styles.titleActions}>
          <button type="button" onClick={() => setDialog("save")}>
            <span aria-hidden="true">♡</span> Save
          </button>
          <button type="button" onClick={share}>
            <span aria-hidden="true">↗</span> Share
          </button>
        </div>
      </div>
      <p role="status" className={styles.shareStatus}>
        {shareStatus}
      </p>
      <p className={styles.rating}>
        {rating ? (
          <>
            <span className={styles.stars} aria-hidden="true">
              ★★★★★
            </span>
            <span className={styles.srOnly}>Rated</span> {rating.value.toFixed(1)}
            <span aria-hidden="true">·</span>
            <span>{rating.count} example ratings</span>
          </>
        ) : (
          <span>{real ? "No ratings yet" : "No example ratings"}</span>
        )}
        <span aria-hidden="true">·</span>
        <span>{price !== null ? `${formatPrice(price)} USD` : real ? "See retailers for prices" : "Price not available"}</span>
        {real ? null : <small>Fictional examples</small>}
      </p>
      <p className={styles.desc}>{summary}</p>
      <p className={styles.meta}>
        {source ? (
          <>
            <span>
              Product data:{" "}
              <a href={source.url} target="_blank" rel="noopener noreferrer">
                {source.name}
              </a>{" "}
              (ODbL)
            </span>
            <span>Reviews unavailable</span>
          </>
        ) : (
          <>
            <span>Example product</span>
            <span>Reviews unavailable</span>
            <span>US · example</span>
          </>
        )}
      </p>
      <div className={styles.actions}>
        <button type="button" className={styles.outline} onClick={() => setDialog("routine")}>
          + Add to routine
        </button>
      </div>

      <Modal open={dialog === "save"} onClose={close} labelledBy={saveTitle} className={styles.dialog}>
        <div className={styles.dialogHead}>
          <h2 id={saveTitle}>Save this product</h2>
          <CloseButton onClick={close} />
        </div>
        <Tabs
          label="Save to"
          classNames={{ list: styles.saveTabs, tab: styles.saveTab, panel: styles.savePanel }}
          tabs={[
            { id: "shelves", label: "Shelves", content: <SaveToShelf productId={productId} /> },
            { id: "routines", label: "Routines", content: <AddToRoutine products={products} variant="dialog" /> },
          ]}
        />
        <button type="button" className={styles.confirm} onClick={close}>
          Done
        </button>
        <p className={styles.local}>Saved only in this browser on this device.</p>
      </Modal>

      <Modal open={dialog === "routine"} onClose={close} labelledBy={routineTitle} className={`${styles.dialog} ${styles.routineDialog}`}>
        <div className={styles.productHead}>
          <span aria-hidden="true">✳</span>
          <div>
            <small>{brandName}</small>
            <b>{name}</b>
          </div>
          <CloseButton onClick={close} />
        </div>
        <h2 id={routineTitle} className={styles.routineTitle}>
          Add it to your routine. <span>Pick when you&apos;ll use it.</span>
        </h2>
        <AddToRoutine products={products} variant="dialog" />
      </Modal>
    </>
  );
}
