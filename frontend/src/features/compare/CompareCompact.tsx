"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./CompareResult.module.css";

type Summary = { name: string; brand?: string; tone?: string; details: readonly string[] };

// The prototype's compact comparison header (comparison-page.js updateCompact): the tab row stays under the site header,
// and this pair summary appears above it once the product card has scrolled away.
export function CompareCompact({ products, cardId }: { products: readonly [Summary, Summary]; cardId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const row = ref.current?.parentElement;
    const card = document.getElementById(cardId);
    if (!row || !card) return;
    const update = () => {
      const headerBottom = Math.max(0, document.querySelector("header")?.getBoundingClientRect().bottom ?? 0);
      row.style.setProperty("--cmp-header-offset", `${headerBottom}px`);
      const isCompact = card.getBoundingClientRect().bottom <= headerBottom;
      setCompact(isCompact);
      // Keyboard focus and in-page links scroll targets clear of the header and the sticky row (WCAG 2.4.11).
      document.documentElement.style.scrollPaddingTop = `${headerBottom + row.offsetHeight + 8}px`;
    };

    // WebKit ignores scroll-padding when it scrolls to focus, so focus that lands under the sticky row is scrolled clear.
    const keepFocusClear = (event: FocusEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (!target || row.contains(target)) return;
      const clear = row.getBoundingClientRect().bottom + 8;
      const rect = target.getBoundingClientRect();
      if (rect.top < clear) window.scrollBy({ top: rect.top - clear, behavior: "instant" });
    };
    document.addEventListener("focusin", keepFocusClear);
    const first = window.requestAnimationFrame(update);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.cancelAnimationFrame(first);
      document.removeEventListener("focusin", keepFocusClear);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      document.documentElement.style.scrollPaddingTop = "";
    };
  }, [cardId]);

  return (
    <div ref={ref} className={compact ? styles.compact : styles.srOnly} aria-hidden={!compact}>
      {products.map((p, index) => (
        <div key={p.name} className={index === 1 ? styles.end : undefined} style={{ order: index * 2 }}>
          <span className={styles.icon} style={p.tone ? { background: p.tone } : undefined} aria-hidden="true">
            ✳
          </span>
          <span>
            {p.brand ? <small>{p.brand}</small> : null}
            <b>{p.name}</b>
            {p.details.map((line) => (
              <small key={line}>{line}</small>
            ))}
          </span>
        </div>
      ))}
      <strong style={{ order: 1 }} aria-hidden="true">
        VS
      </strong>
    </div>
  );
}
