"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { ProductDetail } from "@/data/repositories/products";
import type { Concern } from "@/data/types";
import { CONTEXT_FIELDS, MAX_QUERY_LENGTH, SKIN_TYPES, UNSUPPORTED_CONCERNS, type ContextValues } from "./finder-options";
import { FinderResults } from "./FinderResults";
import { API_ENABLED } from "@/lib/api/config";
import { PhotoPreview } from "./PhotoPreview";
import { findProducts, isSearchActive } from "./search";
import { clearFinderSession, updateFinderSession, useFinderSession } from "./useFinderSession";
import { cleanCategoryId } from "./finder-session";
import styles from "./Finder.module.css";

const toggle = <T,>(list: readonly T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

const listWords = (items: readonly string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

// The prototype's "Try a concern" shortcuts; each one searches for its own words.
const QUICK_SEARCHES = ["Dryness", "Acne & breakouts", "Dark spots", "Sensitive skin"] as const;

export function Finder({ catalog, concerns }: { catalog: ProductDetail[]; concerns: Concern[] }) {
  const session = useFinderSession();
  const queryRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const concernsId = useId();
  const skinId = useId();
  const formId = useId();
  const [unsupported, setUnsupported] = useState<string[]>([]);
  const [context, setContext] = useState<ContextValues>({});
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoInAi, setPhotoInAi] = useState(false); // explicit consent to send the photo with AI answers
  // Each Beauty Finder / Search press with a real question asks the AI once (connected mode only).
  const [aiTrigger, setAiTrigger] = useState<{ n: number; query: string } | null>(null);
  const photoAdded = photo !== null;

  const result = findProducts(catalog, session);
  const active = isSearchActive(session) || unsupported.length > 0;
  const count = result.items.length;
  const categoryName = session.category
    ? (catalog.find((detail) => detail.product.categoryId === session.category)?.category?.name ?? null)
    : null;
  const contextUsed = CONTEXT_FIELDS.filter((field) => context[field.id]).map((field) => field.name);

  // Explore menu links arrive as /?category=…#results (one product type) or /?q=…#results (a word search): apply it
  // once, then drop it from the address so a reload keeps the session's own state.
  useEffect(() => {
    const url = new URL(window.location.href);
    const query = url.searchParams.get("q");
    const category = cleanCategoryId(url.searchParams.get("category"));
    if (query === null && !category) return;
    const words = (query ?? "").trim().slice(0, MAX_QUERY_LENGTH);
    if (queryRef.current) queryRef.current.value = words;
    updateFinderSession({ query: words, category, concerns: [], skinTypes: [], tab: "products" });
    url.searchParams.delete("q");
    url.searchParams.delete("category");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, []);

  // Results render further down the page, so a search brings them into view (and focus) once they've updated.
  function showResults() {
    requestAnimationFrame(() => {
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      document.getElementById("results")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      document.getElementById("finder-results-heading")?.focus({ preventScroll: true });
    });
  }

  // Both "Beauty Finder" (in the search bar) and "Search" (under the details) submit this form, so the query box,
  // concerns, skin types and details are all used together.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("query") ?? "").trim().slice(0, MAX_QUERY_LENGTH);
    // With the API on, a real question opens Question analysis and starts the AI answer; otherwise (or with only
    // filters) it shows the matching products, like the prototype's search().
    const askAi = API_ENABLED && query.length >= 3;
    updateFinderSession({ query, category: "", tab: askAi ? "analysis" : "products" });
    if (askAi) setAiTrigger((t) => ({ n: (t?.n ?? 0) + 1, query }));
    showResults();
  }

  function quickSearch(words: string) {
    if (queryRef.current) queryRef.current.value = words;
    updateFinderSession({ query: words, category: "", tab: "products" });
    showResults();
  }

  function clearSearch() {
    clearFinderSession();
    setUnsupported([]);
    if (queryRef.current) queryRef.current.value = "";
    queryRef.current?.focus();
  }


  const chip = (label: string, checked: boolean, onChange: () => void) => (
    <label key={label} className={styles.chip}>
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  );

  return (
    <>
      <section id="finder" role="search" aria-label="Find example products" className={styles.finder}>
        <div className={styles.top}>
          <div>
            <p className={styles.eyebrow}>Your beauty search starts here</p>
            <h2 id={headingId}>What can we help you find?</h2>
            <p className={styles.lede}>Ask a beauty question or tell us what you’re looking for.</p>
          </div>
          <span className={styles.mark} aria-hidden="true">
            ✳
          </span>
        </div>

        <form id={formId} className={styles.form} onSubmit={submit}>
          <span className={styles.searchIcon} aria-hidden="true">
            ⌕
          </span>
          {/* Uncontrolled: a restored query arrives through defaultValue, which never overwrites text already typed. */}
          <input
            ref={queryRef}
            name="query"
            type="search"
            aria-labelledby={headingId}
            defaultValue={session.query}
            maxLength={MAX_QUERY_LENGTH}
            placeholder="Try: What can help with dry, sensitive skin?"
            autoComplete="off"
          />
          <button type="submit" className={styles.submit}>
            Beauty Finder <span aria-hidden="true">↗</span>
          </button>
        </form>

        <div className={styles.context}>
          <div className={styles.contextHeading}>
            <div>
              <p className={styles.eyebrow}>
                <span>Tell us a little more</span>
              </p>
              <h3 id={concernsId}>
                What are you noticing? <small>Choose any</small>
              </h3>
            </div>
            <span className={styles.optional}>All optional</span>
          </div>
          <div role="group" aria-labelledby={concernsId} className={styles.chips}>
            {concerns.map((concern) =>
              chip(concern.label, session.concerns.includes(concern.id), () =>
                updateFinderSession({ concerns: toggle(session.concerns, concern.id) }),
              ),
            )}
            {UNSUPPORTED_CONCERNS.map((label) =>
              chip(label, unsupported.includes(label), () => setUnsupported(toggle(unsupported, label))),
            )}
          </div>
          {unsupported.length > 0 ? (
            <p className={styles.notice}>
              {listWords(unsupported)} {unsupported.length === 1 ? "isn’t" : "aren’t"} in the example catalog yet, so{" "}
              {unsupported.length === 1 ? "it doesn’t" : "they don’t"} change the results.
            </p>
          ) : null}
          <p className={styles.hint}>These details add context to your question. Your description matters most.</p>

          <div className={styles.fields}>
            {CONTEXT_FIELDS.map((field, index) => (
              <div key={field.id} className={styles.field}>
                <label htmlFor={`context-${field.id}`}>
                  {field.label}
                  {index > 0 ? <small> Optional</small> : null}
                </label>
                <select
                  id={`context-${field.id}`}
                  value={context[field.id] ?? ""}
                  onChange={(event) => setContext({ ...context, [field.id]: event.target.value })}
                >
                  <option value="">Not given</option>
                  {field.options.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </div>
            ))}
            <div className={styles.field}>
              <span id={skinId} className={styles.fieldLabel}>
                Skin type<small> Optional</small>
              </span>
              <div role="group" aria-labelledby={skinId} className={styles.skinChips}>
                {SKIN_TYPES.map((skinType) =>
                  chip(skinType.label, session.skinTypes.includes(skinType.id), () =>
                    updateFinderSession({ skinTypes: toggle(session.skinTypes, skinType.id) }),
                  ),
                )}
              </div>
            </div>
          </div>
          {contextUsed.length > 0 ? (
            <p className={styles.notice}>{listWords(contextUsed)}: noted for this page only; not used for matching.</p>
          ) : null}

          <PhotoPreview
              onChange={(file) => {
                setPhoto(file);
                if (!file) setPhotoInAi(false);
              }}
              includeInAi={photoInAi}
              onIncludeInAi={setPhotoInAi}
            />

          <p className={styles.note}>
            {API_ENABLED
              ? "Skin type and concerns filter the catalog. Ask GlowNomi AI (Question analysis tab) to use your other details and photo too."
              : "Prototype: skin type and supported concerns filter example products. Other details and photos are not used for analysis yet."}
          </p>
          <div className={styles.actions}>
            <button type="submit" form={formId} className={styles.searchButton}>
              <span aria-hidden="true">⌕</span> Search
            </button>
            <p className={styles.hint}>
              Your search, concerns and skin types stay in this browser tab until you close it. Other details and photos
              are never saved.
            </p>
          </div>
        </div>

        <div className={styles.quick}>
          <span>Try a concern</span>
          {QUICK_SEARCHES.map((words) => (
            <button key={words} type="button" onClick={() => quickSearch(words)}>
              {words}
            </button>
          ))}
        </div>

        <p role="status" className={styles.srOnly}>
          {!active
            ? ""
            : count === 0
              ? `No ${API_ENABLED ? "" : "example "}products match.`
              : `${count} ${API_ENABLED ? "" : "example "}product${count === 1 ? " matches" : "s match"}.`}
        </p>
      </section>

      <FinderResults
        active={active}
        result={result}
        session={session}
        concerns={concerns}
        categoryName={categoryName}
        hasExamples={catalog.some((detail) => detail.product.isExample !== false)}
        notUsed={[
          ...unsupported.map((label) => `${label} (not in the example catalog)`),
          ...contextUsed,
          ...(photoAdded ? [API_ENABLED ? "Photo (only used by the AI answer, if you include it)" : "Photo (not analysed)"] : []),
        ]}
        onClear={clearSearch}
        aiContext={{ context, extraConcerns: unsupported, photo: photoInAi ? photo : null }}
        aiTrigger={aiTrigger}
      />
    </>
  );
}
