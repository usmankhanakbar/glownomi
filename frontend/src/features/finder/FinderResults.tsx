"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MockBadge } from "@/components/ui/MockBadge";
import { Tabs } from "@/components/ui/Tabs";
import type { Concern } from "@/data/types";
import { ProductCard } from "@/features/products/ProductCard";
import { API_ENABLED } from "@/lib/api/config";
import { AiConversation, AiProducts, AiRemedies, AiReviews, AiVideos } from "./AiPanels";
import { isResultTab, RESULT_TABS, SKIN_TYPES } from "./finder-options";
import type { FinderSession } from "./finder-session";
import { SORTS, sortItems, type FinderResult, type SortId } from "./search";
import { useAiAnalysis, type AiRequest } from "./useAiAnalysis";
import { updateFinderSession } from "./useFinderSession";
import styles from "./Finder.module.css";

type FinderResultsProps = {
  active: boolean;
  result: FinderResult;
  session: FinderSession;
  concerns: Concern[];
  categoryName?: string | null; // the product type picked in the Explore menu, if any
  hasExamples?: boolean; // whether the catalog still includes the fictional example products
  notUsed: string[];
  onClear: () => void;
  aiContext?: Pick<AiRequest, "context" | "extraConcerns" | "photo">; // used only when the API is on
  aiTrigger?: { n: number; query: string } | null; // a new n starts an AI answer for that query
};

// Titles and copy follow the prototype's example output cards (app.js render()).
const PREVIEW = {
  videos: ["Example video results", "Videos aren’t connected in this prototype, so none are shown."],
  remedies: [
    "Natural care ideas",
    "Natural care ideas aren’t available in this prototype. GlowNomi is educational and doesn’t give medical advice.",
  ],
  reviews: ["Example review insights", "Reviews aren’t connected in this prototype, so there are no review insights."],
} as const;

function ResultCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className={styles.resultCard}>
      <p className={styles.eyebrow}>Beauty Finder · Example output</p>
      <h3>{title}</h3>
      {children}
      {API_ENABLED ? null : <p>No AI analysis or personalized advice is connected yet.</p>}
    </article>
  );
}

export function FinderResults({
  active,
  result,
  session,
  concerns,
  categoryName,
  hasExamples = true,
  notUsed,
  onClear,
  aiContext,
  aiTrigger,
}: FinderResultsProps) {
  const [sort, setSort] = useState<SortId>("suggested");
  const ai = useAiAnalysis();
  const aiAnalysis = ai.chat.latest; // the newest finished answer feeds the products, videos and natural care tabs
  const askAi = (query = session.query) =>
    ai.start({
      query,
      concerns: session.concerns,
      skinTypes: session.skinTypes,
      extraConcerns: aiContext?.extraConcerns ?? [],
      context: aiContext?.context ?? {},
      photo: aiContext?.photo ?? null, // only set when the person ticked "Use this photo in my AI answer"
    });

  // Beauty Finder / Search: start the AI answer once per press. The ref keeps the latest filters and details
  // without re-running the effect when they change.
  const askRef = useRef(askAi);
  useEffect(() => {
    askRef.current = askAi;
  });
  useEffect(() => {
    if (API_ENABLED && aiTrigger && aiTrigger.query.length >= 3) askRef.current(aiTrigger.query);
  }, [aiTrigger]);
  const empty = result.items.length === 0;
  const filters = [
    ...(session.category ? [`Type: ${categoryName ?? session.category}`] : []),
    ...concerns.filter((concern) => session.concerns.includes(concern.id)).map((concern) => concern.label),
    ...SKIN_TYPES.filter((skinType) => session.skinTypes.includes(skinType.id)).map((s) => `${s.label} skin`),
  ];

  const analysis = !active ? (
    <ResultCard title="Start with your question">
      <p>Tell us what you would like help with above. This preview shows where future guidance would appear.</p>
    </ResultCard>
  ) : (
    <ResultCard title={API_ENABLED ? "How these products were matched" : "Question analysis"}>
      <dl className={styles.analysis}>
        <dt>Words matched</dt>
        <dd>{result.usedTerms.length > 0 ? result.usedTerms.join(", ") : "None"}</dd>
        {result.unknownTerms.length > 0 ? (
          <>
            <dt>Not in any example product</dt>
            <dd>{result.unknownTerms.join(", ")} (ignored)</dd>
          </>
        ) : null}
        {result.commonWords.length > 0 ? (
          <>
            <dt>Common words skipped</dt>
            <dd>{result.commonWords.join(", ")}</dd>
          </>
        ) : null}
        <dt>Filters used</dt>
        <dd>{filters.length > 0 ? filters.join(", ") : "None"}</dd>
        <dt>Not used for matching</dt>
        <dd>{notUsed.length > 0 ? notUsed.join("; ") : "Nothing"}</dd>
      </dl>
      <p>
        This explains a simple word and tag match{API_ENABLED && !hasExamples ? "" : " on fictional examples"}. It isn’t AI,
        a diagnosis or advice.
      </p>
    </ResultCard>
  );

  const analysisTab = API_ENABLED ? (
    <>
      <AiConversation
        messages={ai.chat.messages}
        sending={ai.chat.sending}
        canAsk={session.query.trim().length >= 3}
        onAsk={() => askAi()}
        onFollowUp={ai.followUp}
        onNewQuestion={ai.reset}
        onRetry={(message) => {
          ai.dismiss(message.id);
          message.retry?.();
        }}
        hasPhoto={false /* the photo choice now sits under the photo itself */}
        includePhoto={false}
        onIncludePhoto={() => undefined}
      />
      {aiAnalysis ? <AiProducts analysis={aiAnalysis} limit={3} /> : null}
    </>
  ) : (
    analysis
  );

  // Before a search, the prototype lists the whole example catalog here ("6 example products to explore").
  const products = (
    <>
      <div className={styles.toolbar}>
        <div>
          <strong>
            {result.items.length} {API_ENABLED ? "" : "example "}product{result.items.length === 1 ? "" : "s"}
            {active ? "" : " to explore"}
          </strong>{" "}
          {active && session.query ? <small>for “{session.query}”</small> : null}
          {session.category ? (
            <span className={styles.typeChip}>
              {categoryName ?? "This product type"}
              <button
                type="button"
                aria-label={`Show all products, not only ${categoryName ?? "this type"}`}
                onClick={() => updateFinderSession({ category: "" })}
              >
                ×
              </button>
            </span>
          ) : null}
        </div>
        <label>
          Sort by{" "}
          <select value={sort} onChange={(event) => setSort(event.target.value as SortId)}>
            {SORTS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className={styles.disclaimer}>
        {API_ENABLED
          ? hasExamples
            ? "Real products (from Open Beauty Facts) and fictional examples. Results are a word and tag match, not a recommendation."
            : "Real products from Open Beauty Facts. Results are a word and tag match, not a recommendation."
          : "Examples only · Prices and products are fictional. Results are a word and tag match, not a recommendation."}
      </p>
      {empty ? (
        // The prototype's .finder-empty block
        <div className={styles.emptyBlock}>
          <span aria-hidden="true">⌕</span>
          <h3>{API_ENABLED ? "No products found" : "No examples found"}</h3>
          <p>
            Try a different search or clear your filters.
            {API_ENABLED ? "" : " Results come from a small, fictional catalog."}
          </p>
          <button type="button" className={styles.clear} onClick={onClear}>
            Clear filters &amp; search
          </button>
        </div>
      ) : (
        <ul className={styles.grid}>
          {sortItems(result.items, sort).map((detail) => (
            <li key={detail.product.id}>
              <ProductCard detail={detail} />
            </li>
          ))}
        </ul>
      )}
    </>
  );

  const preview = (id: keyof typeof PREVIEW) => (
    <ResultCard title={PREVIEW[id][0]}>
      <p>
        <MockBadge>Preview only</MockBadge> {PREVIEW[id][1]}
      </p>
    </ResultCard>
  );

  return (
    <section id="results" aria-labelledby="finder-results-heading" className={styles.results}>
      <div className={styles.sectionHeading}>
        <div>
          <p className={styles.eyebrow}>Your discovery space</p>
          <h2 id="finder-results-heading" tabIndex={-1}>
            Your Search Results
          </h2>
        </div>
        <Link href="/profile" className={styles.textButton}>
          Edit skin profile <span aria-hidden="true">↗</span>
        </Link>
      </div>
      <p className={styles.resultsNotice}>
        <span aria-hidden="true">✳</span>{" "}
        {API_ENABLED
          ? hasExamples
            ? "Some catalog products are fictional examples. AI answers are general guidance, not a diagnosis or medical advice."
            : "AI answers are general guidance, not a diagnosis or medical advice."
          : "Prototype preview: sample content only. Live search, personalized recommendations, and product data are not connected."}
      </p>
      <Tabs
        label="Search results"
        defaultTabId={session.tab}
        onChange={(tabId) => {
          if (isResultTab(tabId)) updateFinderSession({ tab: tabId });
        }}
        classNames={{ list: styles.tabList, tab: styles.tab, panel: styles.tabPanel }}
        tabs={RESULT_TABS.map((tab) => ({
          id: tab.id,
          label: tab.label,
          content:
            tab.id === "analysis"
              ? analysisTab
              : tab.id === "products"
                ? API_ENABLED
                  ? aiAnalysis
                    ? (
                        // After an AI answer: its picks first. The word match of the whole question is mostly noise
                        // in a big catalog, so it stays folded away.
                        <>
                          <AiProducts analysis={aiAnalysis} showEmpty />
                          <details className={styles.wordMatch}>
                            <summary>
                              Or browse the catalog by the words of your question ({result.items.length} product
                              {result.items.length === 1 ? "" : "s"})
                            </summary>
                            {products}
                            {analysis}
                          </details>
                        </>
                      )
                    : <>
                        {products}
                        {active ? analysis : null}
                      </>
                  : products
                : API_ENABLED && tab.id === "videos"
                  ? <AiVideos analysis={aiAnalysis} />
                  : API_ENABLED && tab.id === "remedies"
                    ? <AiRemedies analysis={aiAnalysis} />
                    : API_ENABLED && tab.id === "reviews"
                      ? <AiReviews analysis={aiAnalysis} />
                    : preview(tab.id),
        }))}
      />
    </section>
  );
}
