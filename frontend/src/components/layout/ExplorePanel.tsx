"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EXPLORE_CATEGORIES, exploreHref, hasCatalogItems } from "./explore-categories";
import styles from "./ExplorePanel.module.css";

function PreviewTag() {
  return <span className={styles.previewTag}>Preview</span>;
}

// The body of the Explore panel: category cards, then the selected category's groups, then the browse bar.
// It mounts each time the panel opens, so it starts on Skincare like the prototype.
// `liveCategoryIds` lists the catalog categories that have products (null when unknown): those items link to them.
export function ExplorePanel({
  onNavigate,
  liveCategoryIds = null,
}: {
  onNavigate: () => void;
  liveCategoryIds?: readonly string[] | null;
}) {
  const live = useMemo(() => (liveCategoryIds ? new Set(liveCategoryIds) : null), [liveCategoryIds]);
  const [selectedName, setSelectedName] = useState(EXPLORE_CATEGORIES[0].name);
  const selected = EXPLORE_CATEGORIES.find((category) => category.name === selectedName) ?? EXPLORE_CATEGORIES[0];
  const browsable = selected.groups.some((group) => hasCatalogItems(group.items, live));
  const previews = EXPLORE_CATEGORIES.some((category) =>
    category.groups.some((group) => group.items.some((item) => exploreHref(item, live) === null)),
  );

  return (
    <>
      <div className={styles.layout}>
        <div className={styles.categories} role="group" aria-label="Beauty categories">
          {EXPLORE_CATEGORIES.map((category) => {
            const inCatalog = category.groups.some((group) => hasCatalogItems(group.items, live));
            return (
              <button
                key={category.name}
                type="button"
                className={styles.category}
                aria-pressed={category.name === selected.name}
                onPointerOver={() => setSelectedName(category.name)}
                onClick={() => setSelectedName(category.name)}
              >
                <strong>{category.name}</strong>
                <small>{category.description}</small>
                {inCatalog ? null : <PreviewTag />}
              </button>
            );
          })}
        </div>
        <div className={styles.groups}>
          {selected.groups.map((group) => (
            <section key={group.title} className={styles.group} aria-label={group.title}>
              <h3>
                {group.title}
                {hasCatalogItems(group.items, live) ? null : <PreviewTag />}
              </h3>
              <ul>
                {group.items.map((item) => {
                  const href = exploreHref(item, live);
                  return (
                    <li key={item.label}>
                      {href ? (
                        // A full page load, so the Finder reads ?category= or ?q= as it starts.
                        <a href={href} className={styles.item} onClick={onNavigate}>
                          {item.label}
                        </a>
                      ) : (
                        <span className={`${styles.item} ${styles.previewItem}`}>{item.label}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <div className={styles.bottom}>
        <span>
          {live && live.size > 0
            ? previews
              ? "Browse by product type. Items in italics have no products in the catalog yet."
              : "Browse by product type."
            : "Browse categories in this prototype. Items in italics are previews; product listings are examples."}
          {"  "}
          <Link href="/#finder" className={styles.quickLink} onClick={onNavigate}>
            All products
          </Link>{" "}
          <span className={`${styles.quickLink} ${styles.previewItem}`}>Brands</span>
        </span>
        {browsable ? (
          <Link href="/#finder" className={styles.browse} onClick={onNavigate}>
            Browse all {selected.name} →
          </Link>
        ) : (
          <span className={`${styles.browse} ${styles.browsePreview}`}>Browse all {selected.name} · Preview</span>
        )}
      </div>
    </>
  );
}
