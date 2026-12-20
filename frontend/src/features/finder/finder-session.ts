import { concerns } from "@/data/fixtures/catalog";
import type { ConcernId, SkinType } from "@/data/types";
import { isResultTab, MAX_QUERY_LENGTH, SKIN_TYPES, type ResultTabId } from "./finder-options";

// What the Finder keeps for the current browser tab: the query, supported filters and the selected result tab.
// Context fields, unsupported concerns and photos are never part of it.
export type FinderSession = {
  version: 1;
  query: string;
  concerns: ConcernId[];
  skinTypes: SkinType[];
  category: string; // a catalog category id from an Explore menu link, or ""
  tab: ResultTabId;
};

export const EMPTY_SESSION: FinderSession = { version: 1, query: "", concerns: [], skinTypes: [], category: "", tab: "analysis" };

/** Category ids are lower-case slugs ("face-cleansers"); anything else is ignored. */
export const cleanCategoryId = (value: unknown) =>
  typeof value === "string" && /^[a-z0-9-]{1,64}$/.test(value) ? value : "";

const CONCERN_IDS = concerns.map((concern) => concern.id);
const SKIN_TYPE_IDS = SKIN_TYPES.map((skinType) => skinType.id);

// Keeps only known values, in their canonical order, so tampered or outdated data can't leak into the UI.
function pick<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  return Array.isArray(value) ? allowed.filter((id) => value.includes(id)) : [];
}

export function parseFinderSession(raw: string | null): FinderSession {
  if (!raw) return EMPTY_SESSION;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return EMPTY_SESSION;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return EMPTY_SESSION;
  const data = value as Record<string, unknown>;
  if (data.version !== 1) return EMPTY_SESSION;
  return {
    version: 1,
    query: typeof data.query === "string" ? data.query.slice(0, MAX_QUERY_LENGTH) : "",
    concerns: pick(data.concerns, CONCERN_IDS),
    skinTypes: pick(data.skinTypes, SKIN_TYPE_IDS),
    category: cleanCategoryId(data.category),
    tab: isResultTab(data.tab) ? data.tab : "analysis",
  };
}
