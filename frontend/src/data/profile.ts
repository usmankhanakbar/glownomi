import { concerns, ingredients } from "./fixtures/catalog";
import type { ConcernId, SkinType } from "./types";

// The demo beauty profile from docs/04: the `beautyProfile` slice of the saved-data envelope. Every part is optional,
// and nothing in this prototype uses it to change results or make recommendations.

export type BeautyProfile = { skinType?: SkinType; concerns: ConcernId[]; avoid: string[]; interests: string[] };
export type Option<T extends string = string> = { id: T; label: string };

export const SKIN_TYPES: readonly Option<SkinType>[] = [
  { id: "dry", label: "Dry" },
  { id: "oily", label: "Oily" },
  { id: "combination", label: "Combination" },
  { id: "normal", label: "Normal" },
  { id: "sensitive", label: "Sensitive" },
];
export const CONCERN_OPTIONS: readonly Option<ConcernId>[] = concerns.map((c) => ({ id: c.id, label: c.label }));
export const AVOID_OPTIONS: readonly Option[] = ingredients.map((i) => ({ id: i.id, label: i.name }));
export const INTERESTS: readonly Option[] = [
  { id: "simple-routines", label: "Simple routines" },
  { id: "ingredient-basics", label: "Ingredient basics" },
  { id: "textures", label: "Textures and feel" },
  { id: "sun-care", label: "Sun care" },
  { id: "masks", label: "Masks and treatments" },
];

export const EMPTY_PROFILE: BeautyProfile = { concerns: [], avoid: [], interests: [] };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const known = <T extends string>(value: unknown, options: readonly Option<T>[]): T[] =>
  Array.isArray(value) ? options.filter((o) => value.includes(o.id)).map((o) => o.id) : [];

// Unknown choices are dropped; anything that isn't an object is reported rather than overwritten.
export function parseBeautyProfile(value: unknown): BeautyProfile | null {
  if (value === undefined) return { ...EMPTY_PROFILE };
  if (!isRecord(value)) return null;
  const skinType = SKIN_TYPES.find((s) => s.id === value.skinType)?.id;
  return {
    ...(skinType ? { skinType } : {}),
    concerns: known(value.concerns, CONCERN_OPTIONS),
    avoid: known(value.avoid, AVOID_OPTIONS),
    interests: known(value.interests, INTERESTS),
  };
}

export const hasPreferences = (p: BeautyProfile): boolean =>
  p.skinType !== undefined || p.concerns.length + p.avoid.length + p.interests.length > 0;

const labels = (ids: readonly string[], options: readonly Option[]) =>
  options.filter((o) => ids.includes(o.id)).map((o) => o.label).join(", ") || "Not set";

// The profile as label and value pairs, in a fixed order, for summaries.
export function describeProfile(p: BeautyProfile): { label: string; value: string }[] {
  return [
    { label: "Skin type", value: SKIN_TYPES.find((s) => s.id === p.skinType)?.label ?? "Not set" },
    { label: "Concerns", value: labels(p.concerns, CONCERN_OPTIONS) },
    { label: "Ingredients to avoid", value: labels(p.avoid, AVOID_OPTIONS) },
    { label: "Interests", value: labels(p.interests, INTERESTS) },
  ];
}
