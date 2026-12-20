import type { ProductDetail } from "./repositories/products";
import type { Ingredient } from "./types";

// Skin tool logic over the same catalog as every other page. Ingredient lists are partial examples, so a tool can
// say that a list mentions an ingredient, never that a product is free of it.

export type ToolId = "ingredients" | "alternatives" | "flags";

export const TOOLS: readonly { id: ToolId; title: string; summary: string }[] = [
  { id: "ingredients", title: "Ingredient explorer", summary: "Look up an ingredient and see which example products list it." },
  { id: "alternatives", title: "Product alternatives", summary: "Pick a product and see others in its category or with the same example tags." },
  { id: "flags", title: "Ingredient flags", summary: "Choose ingredients to look out for and see which example lists mention them." },
];

const hasList = (d: ProductDetail) => d.product.ingredients.completeness === "partial";
const lists = (d: ProductDetail, id: string) => d.ingredients.some((i) => i.id === id);

// Every ingredient named in at least one example list, by name.
export function ingredientsIn(catalog: readonly ProductDetail[]): Ingredient[] {
  const byId = new Map(catalog.flatMap((d) => d.ingredients).map((i) => [i.id, i]));
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export function productsListing(catalog: readonly ProductDetail[], ingredientId: string): { listed: ProductDetail[]; unchecked: ProductDetail[] } {
  return { listed: catalog.filter((d) => lists(d, ingredientId)), unchecked: catalog.filter((d) => !hasList(d)) };
}

// Other products in the same category, then products elsewhere that share an example concern tag.
export function alternativesTo(catalog: readonly ProductDetail[], productId: string): { sameCategory: ProductDetail[]; sharedTags: ProductDetail[] } {
  const target = catalog.find((d) => d.product.id === productId);
  if (!target) return { sameCategory: [], sharedTags: [] };
  const others = catalog.filter((d) => d !== target);
  return {
    sameCategory: others.filter((d) => d.product.categoryId === target.product.categoryId),
    sharedTags: others.filter(
      (d) => d.product.categoryId !== target.product.categoryId && d.product.concerns.some((c) => target.product.concerns.includes(c)),
    ),
  };
}

export type FlagResult = {
  flagged: { detail: ProductDetail; matches: string[] }[];
  noMention: ProductDetail[];
  unchecked: ProductDetail[];
};

export function flagProducts(catalog: readonly ProductDetail[], ingredientIds: readonly string[]): FlagResult {
  const result: FlagResult = { flagged: [], noMention: [], unchecked: [] };
  for (const detail of catalog) {
    const matches = detail.ingredients.filter((i) => ingredientIds.includes(i.id)).map((i) => i.name);
    if (!hasList(detail)) result.unchecked.push(detail);
    else if (matches.length > 0) result.flagged.push({ detail, matches });
    else result.noMention.push(detail);
  }
  return result;
}
