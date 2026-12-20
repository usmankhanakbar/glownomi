"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { comparisonHref } from "@/data/comparisons";
import type { ProductDetail } from "@/data/repositories/products";
import { findProducts } from "@/features/finder/search";
import styles from "./CompareLanding.module.css";

const LIMIT = "Two products selected. Remove or replace one to choose another.";

// Mirrors the choices in the URL without a new history entry, so Back from a comparison returns to them.
function keepInUrl(ids: string[]) {
  const query = new URLSearchParams(ids.map((id, i) => [i === 0 ? "first" : "second", id]));
  window.history.replaceState(window.history.state, "", ids.length ? `?${query}` : window.location.pathname);
}

// Keeps up to two different catalog products from the URL, in order.
function initialChoices(catalog: readonly ProductDetail[], ids: (string | null)[]) {
  return ids.filter((id, i): id is string => id !== null && ids.indexOf(id) === i && catalog.some((d) => d.product.id === id));
}

// The prototype's "Let's compare." dialog (compare-landing.js .cl-dialog), opened from the landing page. It opens by
// itself when the URL already holds a choice, as product pages and comparison recovery links do.
export function ComparePicker({ catalog }: { catalog: ProductDetail[] }) {
  const params = useSearchParams();
  const [chosen, setChosen] = useState(() => initialChoices(catalog, [params.get("first"), params.get("second")]));
  const [open, setOpen] = useState(() => params.has("first") || params.has("second"));
  const [replacing, setReplacing] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const uid = useId();
  const nameOf = (id: string) => catalog.find((d) => d.product.id === id)?.product.name ?? id;
  const full = chosen.length === 2 && replacing === null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  function update(next: string[], text: string) {
    setChosen(next);
    setReplacing(null);
    setMessage(text);
    keepInUrl(next);
  }

  function add(id: string) {
    if (full) return setMessage(LIMIT);
    const next = replacing === null ? [...chosen, id] : chosen.map((c, i) => (i === replacing ? id : c));
    const done = next.length === 2 ? "You can compare them now." : "Choose one more product.";
    update(next, replacing === null ? `Added ${nameOf(id)}. ${done}` : `Replaced ${nameOf(chosen[replacing])} with ${nameOf(id)}.`);
  }

  function remove(index: number) {
    update(chosen.filter((_, i) => i !== index), `Removed ${nameOf(chosen[index])}.`);
    search.current?.focus();
  }

  function replace(index: number) {
    if (replacing === index) return update(chosen, `Kept ${nameOf(chosen[index])}.`);
    setReplacing(index);
    setMessage(`Choose a product to replace ${nameOf(chosen[index])}.`);
    search.current?.focus();
  }

  return (
    <>
      <button type="button" className={styles.primary} onClick={() => setOpen(true)}>
        Choose products to compare <span aria-hidden="true">↗</span>
      </button>
      <dialog ref={dialogRef} aria-labelledby={`${uid}-title`} className={styles.dialog} onClose={() => setOpen(false)}>
        <div className={styles.dialogHead}>
          <p className={styles.eyebrow}>Your comparison</p>
          <h2 id={`${uid}-title`}>Let’s compare.</h2>
          <p id={`${uid}-limit`}>Choose two products to see them side by side.</p>
          <button type="button" className={styles.close} aria-label="Close" onClick={() => setOpen(false)}>
            ×
          </button>
        </div>
        <section className={styles.dialogBody} aria-label="Choose two products">
          <ProductSearch catalog={catalog} chosen={chosen} full={full} limitId={`${uid}-limit`} inputRef={search} onAdd={add}>
            <ChoiceSlots chosen={chosen} replacing={replacing} nameOf={nameOf} onRemove={remove} onReplace={replace} />
            <p role="status" className={styles.status}>
              {/* Like the prototype's limit note, shown whenever both slots are filled. */}
              {message || (full ? LIMIT : "")}
            </p>
          </ProductSearch>
        </section>
        <div className={styles.dialogFoot}>
          <p className={styles.count}>{chosen.length} of 2 selected</p>
          {chosen.length === 2 ? (
            <Link
              href={comparisonHref(chosen[0], chosen[1])}
              className={styles.compare}
              // Leave the top layer before the page changes: WebKit can keep the page inert when an open modal is removed.
              onClick={() => dialogRef.current?.close()}
            >
              Compare products <span aria-hidden="true">↗</span>
            </Link>
          ) : (
            <span className={styles.waiting}>Choose {chosen.length === 0 ? "two products" : "one more product"}</span>
          )}
        </div>
      </dialog>
    </>
  );
}

type SearchProps = {
  catalog: ProductDetail[];
  chosen: string[];
  full: boolean;
  limitId: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onAdd: (id: string) => void;
  children: ReactNode;
};

// The search field, then the selected row (passed in), then the example products.
function ProductSearch({ catalog, chosen, full, limitId, inputRef, onAdd, children }: SearchProps) {
  const [query, setQuery] = useState("");
  const results = query.trim() ? findProducts(catalog, { query, concerns: [], skinTypes: [] }).items : catalog;
  return (
    <>
      <label className={styles.search}>
        <span aria-hidden="true">⌕</span>
        <span className={styles.srOnly}>Search the example catalog</span>
        <input
          ref={inputRef}
          type="search"
          value={query}
          placeholder="Search by product or brand"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {children}
      <div className={styles.results}>
        <p className={styles.listLabel}>Explore example products</p>
        {results.length === 0 ? (
          <p className={styles.empty}>No example products match “{query.trim()}”. Try a product, brand or category name.</p>
        ) : (
          <ul className={styles.resultList} aria-label="Example products">
            {results.map((detail) => (
              <ResultItem key={detail.product.id} detail={detail} chosen={chosen.includes(detail.product.id)} full={full} limitId={limitId} onAdd={onAdd} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

type SlotProps = {
  chosen: string[];
  replacing: number | null;
  nameOf: (id: string) => string;
  onRemove: (index: number) => void;
  onReplace: (index: number) => void;
};

function ChoiceSlots({ chosen, replacing, nameOf, onRemove, onReplace }: SlotProps) {
  return (
    <ol className={styles.selected} aria-label="Your choices">
      {[0, 1].map((index) => {
        if (chosen[index] === undefined) {
          return (
            <li key={index} className={styles.chip}>
              {index + 1}. Choose a product
            </li>
          );
        }
        const name = nameOf(chosen[index]);
        return (
          <li key={index} className={styles.chip} data-filled="">
            <span>{replacing === index ? `Replacing ${name}` : name}</span>
            <span>
              {/* One button that toggles, so focus stays on it. */}
              <button type="button" aria-label={`${replacing === index ? "Keep" : "Replace"} ${name}`} onClick={() => onReplace(index)}>
                {replacing === index ? "Keep" : "Replace"}
              </button>
              <button type="button" aria-label={`Remove ${name}`} onClick={() => onRemove(index)}>
                ×
              </button>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

type ResultProps = { detail: ProductDetail; chosen: boolean; full: boolean; limitId: string; onAdd: (id: string) => void };

function ResultItem({ detail: { product, brand, category }, chosen, full, limitId, onAdd }: ResultProps) {
  return (
    <li className={styles.result} data-dim={full && !chosen ? "" : undefined}>
      <span className={styles.miniArt} style={product.image ? { background: product.image.tone } : undefined} aria-hidden="true">
        ✳
      </span>
      <span className={styles.resultText}>
        <strong>{product.name}</strong>
        <small>{[brand?.name, category?.name].filter(Boolean).join(" · ")}</small>
      </span>
      {chosen ? (
        <span className={styles.chosen}>
          <span aria-hidden="true">✓</span>
          <span className={styles.srOnly}>Chosen</span>
        </span>
      ) : (
        <button
          type="button"
          className={styles.add}
          aria-label={`Add ${product.name}`}
          aria-disabled={full || undefined}
          aria-describedby={full ? limitId : undefined}
          onClick={() => onAdd(product.id)}
        >
          +
        </button>
      )}
    </li>
  );
}
