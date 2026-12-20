import type { ProductDetail } from "./repositories/products";
import type { CuratedComparison } from "./types";

// Comparison rules, plus recent comparisons: the `recentComparisons` slice of the saved-data envelope, newest first.

type Pair = { firstId: string; secondId: string };
export type RecentComparison = Pair & { viewedAt: string };
export type ComparisonView =
  | { state: "ok"; first: ProductDetail; second: ProductDetail }
  | { state: "same"; product: ProductDetail }
  | { state: "unknown"; unknownIds: string[]; known: ProductDetail[] };

export const MAX_RECENT = 6;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === "string" && v !== "";

export const comparisonHref = (firstId: string, secondId: string) =>
  `/compare/${encodeURIComponent(firstId)}/${encodeURIComponent(secondId)}`;

// A/B and B/A are the same comparison.
export const samePair = (pair: Pair, firstId: string, secondId: string) =>
  (pair.firstId === firstId && pair.secondId === secondId) || (pair.firstId === secondId && pair.secondId === firstId);

// The list is only history, so entries it can't read are dropped instead of blocking the rest of the saved data.
// Anything other than a list returns null and is reported, like every other unreadable slice.
export function parseRecent(value: unknown): RecentComparison[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  const list: RecentComparison[] = [];
  for (const v of value) {
    if (!isRecord(v) || !isId(v.firstId) || !isId(v.secondId) || typeof v.viewedAt !== "string") continue;
    if (v.firstId === v.secondId || list.some((r) => samePair(r, v.firstId as string, v.secondId as string))) continue;
    list.push({ firstId: v.firstId, secondId: v.secondId, viewedAt: v.viewedAt });
  }
  return list.slice(0, MAX_RECENT);
}

// The latest view moves its pair to the top, in the order it was viewed.
export const recordComparison = (list: readonly RecentComparison[], firstId: string, secondId: string, viewedAt: string) =>
  [{ firstId, secondId, viewedAt }, ...list.filter((r) => !samePair(r, firstId, secondId))].slice(0, MAX_RECENT);

// Adds a view to the saved data and keeps every other slice; null, so nothing is written, if the list can't be read.
export function withViewed(data: Record<string, unknown>, firstId: string, secondId: string, viewedAt: string) {
  const recent = parseRecent(data.recentComparisons);
  return recent && { ...data, recentComparisons: recordComparison(recent, firstId, secondId, viewedAt) };
}

// Only two different products that are both in the catalog can be compared.
export function checkComparison(catalog: readonly ProductDetail[], firstId: string, secondId: string): ComparisonView {
  const find = (id: string) => catalog.find((d) => d.product.id === id);
  const [first, second] = [find(firstId), find(secondId)];
  if (first && second) return first === second ? { state: "same", product: first } : { state: "ok", first, second };
  const unknownIds = [...new Set([firstId, secondId].filter((id) => !find(id)))];
  return { state: "unknown", unknownIds, known: [first, second].filter((d): d is ProductDetail => d !== undefined) };
}

// Curated pairs that share a product or a category with this comparison, not counting the pair itself.
export function similarComparisons(
  curated: readonly CuratedComparison[],
  catalog: readonly ProductDetail[],
  first: ProductDetail,
  second: ProductDetail,
) {
  const ids = [first.product.id, second.product.id];
  const categories = [first.product.categoryId, second.product.categoryId];
  const related = (id: string) =>
    ids.includes(id) || categories.includes(catalog.find((d) => d.product.id === id)?.product.categoryId ?? "");
  return curated.filter((c) => !samePair(c, ids[0], ids[1]) && (related(c.firstId) || related(c.secondId)));
}
