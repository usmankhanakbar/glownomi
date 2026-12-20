import type { ProductDetail } from "@/data/repositories/products";
import type { ConcernId, SkinType } from "@/data/types";

export type FinderCriteria = {
  query: string;
  concerns: readonly ConcernId[];
  skinTypes: readonly SkinType[];
  category?: string; // only products in this catalog category (from an Explore menu link)
};

export type FinderResult = {
  items: ProductDetail[];
  usedTerms: string[]; // words that matched at least one example product
  commonWords: string[]; // skipped because they carry no product meaning
  unknownTerms: string[]; // no example product mentions them, so they are ignored
};

// Common words never filter results (list from the reference prototype, plus a few pronouns and fillers).
const COMMON_WORDS = new Set([
  "a", "an", "the", "for", "with", "and", "or", "my", "me", "i", "is", "it", "of", "in", "on", "what", "can",
  "help", "helps", "how", "to", "skin", "skincare", "product", "products", "find", "need", "want", "good", "best",
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

// A deliberately simple plural rule: "serums" matches "serum". This is a word match, not language understanding.
const stem = (word: string) => (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word);

function searchableWords({ product, brand, category, concerns, ingredients }: ProductDetail): string[] {
  const text = [
    product.name,
    brand?.name,
    category?.name,
    ...concerns.map((concern) => concern.label),
    ...product.skinTypes,
    ...ingredients.map((ingredient) => ingredient.name),
    ...product.tags,
  ].join(" ");
  return tokenize(text).map(stem);
}

const mentions = (words: string[], term: string) => words.some((word) => word.startsWith(term));

export const isSearchActive = (criteria: FinderCriteria) =>
  criteria.query.trim() !== "" || criteria.concerns.length > 0 || criteria.skinTypes.length > 0 || Boolean(criteria.category);

// Every known word must match; within concerns and within skin types any selection matches; the groups combine.
export function findProducts(catalog: readonly ProductDetail[], criteria: FinderCriteria): FinderResult {
  const index = catalog
    .filter((detail) => !criteria.category || detail.product.categoryId === criteria.category)
    .map((detail) => ({ detail, words: searchableWords(detail) }));
  const tokens = [...new Set(tokenize(criteria.query))];
  const commonWords = tokens.filter((token) => COMMON_WORDS.has(token) || token.length < 2);
  const candidates = [...new Set(tokens.filter((token) => !commonWords.includes(token)).map(stem))];
  const usedTerms = candidates.filter((term) => index.some((entry) => mentions(entry.words, term)));
  const unknownTerms = candidates.filter((term) => !usedTerms.includes(term));

  // A question whose words no example product mentions matches nothing, rather than everything.
  if (candidates.length > 0 && usedTerms.length === 0) return { items: [], usedTerms, commonWords, unknownTerms };

  const items = index
    .filter(
      ({ detail, words }) =>
        usedTerms.every((term) => mentions(words, term)) &&
        (criteria.concerns.length === 0 || detail.product.concerns.some((id) => criteria.concerns.includes(id))) &&
        (criteria.skinTypes.length === 0 || detail.product.skinTypes.some((id) => criteria.skinTypes.includes(id))),
    )
    .map(({ detail }) => detail);
  return { items, usedTerms, commonWords, unknownTerms };
}

// The prototype's result sort (finder.js #finder-sort). Products without a price go last when sorting by price.
export const SORTS = [
  { id: "suggested", label: "Suggested order" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
  { id: "name", label: "Name" },
] as const;
export type SortId = (typeof SORTS)[number]["id"];

export function sortItems(items: readonly ProductDetail[], sort: SortId): ProductDetail[] {
  const price = (detail: ProductDetail) => detail.product.price?.amount;
  const byPrice = (direction: 1 | -1) => (a: ProductDetail, b: ProductDetail) => {
    const [x, y] = [price(a), price(b)];
    if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1;
    return (x - y) * direction;
  };
  if (sort === "price-asc") return [...items].sort(byPrice(1));
  if (sort === "price-desc") return [...items].sort(byPrice(-1));
  if (sort === "name") return [...items].sort((a, b) => a.product.name.localeCompare(b.product.name));
  return [...items];
}
