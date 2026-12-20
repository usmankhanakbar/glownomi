"use client";

import { useEffect, useRef, useState } from "react";
import { formatPrice } from "@/lib/format";
import styles from "./ProductStickyBar.module.css";

// Opens the product's Save or routine dialog, which live in ProductIntro.
export const PRODUCT_DIALOG_EVENT = "glownomi:product-dialog";
export type ProductDialog = "save" | "routine";

const TABLIST = '[role="tablist"][aria-label="Product details"]';

type ProductStickyBarProps = {
  name: string;
  brandName?: string;
  tone?: string;
  rating: { value: number; count: number } | null;
  price: number | null;
};

// The prototype's sticky product bar (product-page.js updateProductSticky): it sits under the site header and shows a
// compact summary, actions and section tabs once the page's own tab row has scrolled under the header.
// No Shop button: retailer links stay out of this prototype (docs/09).
export function ProductStickyBar({ name, brandName, tone, rating, price }: ProductStickyBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const [tabs, setTabs] = useState<{ label: string; selected: boolean }[]>([]);

  useEffect(() => {
    const bar = barRef.current;
    const tablist = document.querySelector(TABLIST);
    const row = tablist?.parentElement ?? tablist;
    if (!bar || !row) return;

    const readTabs = () =>
      setTabs(
        [...(tablist?.querySelectorAll('[role="tab"]') ?? [])].map((tab) => ({
          label: tab.textContent ?? "",
          selected: tab.getAttribute("aria-selected") === "true",
        })),
      );
    const update = () => {
      const headerBottom = Math.max(0, document.querySelector("header")?.getBoundingClientRect().bottom ?? 0);
      bar.style.setProperty("--header-offset", `${headerBottom}px`);
      const isCompact = row.getBoundingClientRect().bottom <= headerBottom;
      setCompact(isCompact);
      // Keyboard focus and in-page links scroll targets clear of the header and this bar (WCAG 2.4.11).
      document.documentElement.style.scrollPaddingTop = isCompact ? `${headerBottom + bar.offsetHeight + 8}px` : "";
    };

    const first = window.requestAnimationFrame(() => {
      readTabs();
      update();
    });

    // WebKit ignores scroll-padding when it scrolls to focus, so focus that lands under the sticky row is scrolled clear.
    const keepFocusClear = (event: FocusEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (!target || !bar.firstElementChild || bar.contains(target)) return; // only while the bar is compact
      const clear = bar.getBoundingClientRect().bottom + 8;
      const rect = target.getBoundingClientRect();
      if (rect.top < clear) window.scrollBy({ top: rect.top - clear, behavior: "instant" });
    };
    document.addEventListener("focusin", keepFocusClear);
    const observer = new MutationObserver(readTabs);
    if (tablist) observer.observe(tablist, { attributes: true, subtree: true, attributeFilter: ["aria-selected"] });
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.cancelAnimationFrame(first);
      observer.disconnect();
      document.removeEventListener("focusin", keepFocusClear);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      document.documentElement.style.scrollPaddingTop = "";
    };
  }, []);

  const open = (dialog: ProductDialog) => window.dispatchEvent(new CustomEvent(PRODUCT_DIALOG_EVENT, { detail: dialog }));

  function showTab(label: string) {
    const tab = [...document.querySelectorAll<HTMLElement>(`${TABLIST} [role="tab"]`)].find((t) => t.textContent === label);
    tab?.click();
    const panel = tab ? document.getElementById(tab.getAttribute("aria-controls") ?? "") : null;
    panel?.scrollIntoView({ block: "start" });
  }

  const details = [
    rating ? `★ ${rating.value.toFixed(1)} · ${rating.count} example ratings` : "No example ratings",
    price !== null ? `${formatPrice(price)} USD` : "Price not available",
    "fictional",
  ].join(" · ");

  return (
    <div ref={barRef} className={compact ? `${styles.bar} ${styles.compact}` : styles.bar}>
      {compact ? (
        <>
          <div className={styles.summary}>
            <span className={styles.art} style={tone ? { background: tone } : undefined} aria-hidden="true">
              ✳
            </span>
            <span className={styles.text}>
              {brandName ? <small>{brandName}</small> : null}
              <b>{name}</b>
              <small>{details}</small>
            </span>
            <div className={styles.actions}>
              <button type="button" aria-label="Save product" onClick={() => open("save")}>
                Save
              </button>
              <button type="button" aria-label="Add to routine" onClick={() => open("routine")}>
                + Routine
              </button>
            </div>
          </div>
          <nav className={styles.nav} aria-label="Product sections">
            {tabs.map((tab) => (
              <button key={tab.label} type="button" aria-current={tab.selected ? "true" : undefined} onClick={() => showTab(tab.label)}>
                {tab.label}
              </button>
            ))}
          </nav>
        </>
      ) : null}
    </div>
  );
}
