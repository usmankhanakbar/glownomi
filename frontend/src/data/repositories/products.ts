import * as fixtures from "@/data/fixtures/catalog";
import { serverApiOrigin } from "@/lib/api/config";
import type { Brand, Category, Concern, CuratedComparison, Ingredient, Product } from "@/data/types";

export type ProductSort = "name" | "price-low" | "price-high";

export type ProductList = { items: Product[]; total: number };

// A product with its brand, category, concern labels and ingredients resolved from the same catalog.
export type ProductDetail = {
  product: Product;
  brand: Brand | null;
  category: Category | null;
  concerns: Concern[];
  ingredients: Ingredient[];
};

type CatalogData = {
  brands: readonly Brand[];
  categories: readonly Category[];
  concerns: readonly Concern[];
  ingredients: readonly Ingredient[];
  products: readonly Product[];
  curatedComparisons: readonly CuratedComparison[];
};

// Where the catalog comes from: the bundled fictional fixtures, or the Django API (GET /api/v1/catalog/) when
// GLOWNOMI_API_URL is set. Django is seeded from these same fixtures, so both return identical shapes and ids.
// Only server components use this repository, so the API address never reaches the browser bundle.
//
// The catalog is kept in this server process's memory for a minute rather than in Next's fetch cache: with a full
// product scrape it is over 2 MB, which Next's data cache refuses to store (it would warn and refetch every time).
const CACHE_SECONDS = 60;
let cached: { at: number; data: Promise<CatalogData> } | null = null;

async function fetchCatalog(origin: string): Promise<CatalogData> {
  const response = await fetch(`${origin}/api/v1/catalog/`, { headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) throw new Error(`The catalog API answered ${response.status} (${origin}/api/v1/catalog/).`);
  return (await response.json()) as CatalogData;
}

async function loadCatalog(): Promise<CatalogData> {
  const origin = serverApiOrigin();
  if (!origin) return fixtures;
  if (!cached || Date.now() - cached.at > CACHE_SECONDS * 1000) {
    const data = fetchCatalog(origin);
    cached = { at: Date.now(), data };
    data.catch(() => {
      if (cached?.data === data) cached = null; // try again on the next request
    });
  }
  return cached.data;
}

function indexes(data: CatalogData) {
  return {
    brandById: new Map(data.brands.map((brand) => [brand.id, brand])),
    categoryById: new Map(data.categories.map((category) => [category.id, category])),
    concernById: new Map(data.concerns.map((concern) => [concern.id, concern])),
    ingredientById: new Map(data.ingredients.map((ingredient) => [ingredient.id, ingredient])),
  };
}

const byName = (a: Product, b: Product) => a.name.localeCompare(b.name, "en");

// Products without a price sort last in both directions.
const comparators: Record<ProductSort, (a: Product, b: Product) => number> = {
  name: byName,
  "price-low": (a, b) =>
    (a.price?.amount ?? Number.POSITIVE_INFINITY) - (b.price?.amount ?? Number.POSITIVE_INFINITY) || byName(a, b),
  "price-high": (a, b) => (b.price?.amount ?? -1) - (a.price?.amount ?? -1) || byName(a, b),
};

async function catalog() {
  const data = await loadCatalog();
  const maps = indexes(data);
  const ingredientsOf = (product: Product): Ingredient[] => {
    const ids: readonly string[] = product.ingredients.ids;
    return ids.flatMap((id) => maps.ingredientById.get(id) ?? []);
  };
  const toDetail = (product: Product): ProductDetail => ({
    product,
    brand: maps.brandById.get(product.brandId) ?? null,
    category: maps.categoryById.get(product.categoryId) ?? null,
    concerns: product.concerns.flatMap((id) => maps.concernById.get(id) ?? []),
    ingredients: ingredientsOf(product),
  });
  return { data, toDetail, ingredientsOf };
}

// The async API is the boundary between the pages and the data source (fixtures or Django).
export const productRepository = {
  async list({ sort = "name" }: { sort?: ProductSort } = {}): Promise<ProductList> {
    const { data } = await catalog();
    const items = [...data.products].sort(comparators[sort]);
    return { items, total: items.length };
  },

  async listDetails(): Promise<ProductDetail[]> {
    const { data, toDetail } = await catalog();
    return [...data.products].sort(byName).map(toDetail);
  },

  /** Other example products in catalog order, for "Often compared with" (a mock rule, not a ranking). */
  async listRelated(productId: string, limit: number): Promise<ProductDetail[]> {
    const { data, toDetail } = await catalog();
    return data.products.filter((product) => product.id !== productId).slice(0, limit).map(toDetail);
  },

  /**
   * Products most like this one, for "Often compared with": same category first, then shared concerns, skin types
   * and ingredients. Real products win ties over fictional examples; remaining ties keep catalog order.
   */
  async listSimilar(productId: string, limit: number): Promise<ProductDetail[]> {
    const { data, toDetail } = await catalog();
    const target = data.products.find((product) => product.id === productId);
    if (!target) return [];
    const shared = <T,>(a: readonly T[], b: readonly T[]) => a.filter((x) => b.includes(x)).length;
    const targetIngredients: readonly string[] = target.ingredients.ids;
    return data.products
      .map((product, order) => ({ product, order }))
      .filter(({ product }) => product.id !== productId)
      .map(({ product, order }) => {
        const ingredients: readonly string[] = product.ingredients.ids;
        const score =
          (product.categoryId === target.categoryId ? 6 : 0) +
          2 * shared(product.concerns, target.concerns) +
          shared(product.skinTypes, target.skinTypes) +
          0.5 * Math.min(4, shared(ingredients, targetIngredients));
        return { product, order, score, real: product.isExample === false };
      })
      .sort((a, b) => b.score - a.score || Number(b.real) - Number(a.real) || a.order - b.order)
      .slice(0, limit)
      .map(({ product }) => toDetail(product));
  },

  /** Ids of the categories that have at least one product, for the Explore menu's live links. */
  async listCategoryIdsInUse(): Promise<string[]> {
    const { data } = await catalog();
    return [...new Set(data.products.map((product) => product.categoryId))];
  },

  async listConcerns(): Promise<Concern[]> {
    const { data } = await catalog();
    return [...data.concerns];
  },

  async listCuratedComparisons(): Promise<CuratedComparison[]> {
    const { data } = await catalog();
    return [...data.curatedComparisons];
  },

  async getBySlug(slug: string): Promise<Product | null> {
    const { data } = await catalog();
    return data.products.find((product) => product.slug === slug) ?? null;
  },

  async getDetail(slug: string): Promise<ProductDetail | null> {
    const { data, toDetail } = await catalog();
    const product = data.products.find((item) => item.slug === slug);
    return product ? toDetail(product) : null;
  },

  // Keeps the requested order and skips ids that no longer exist.
  async getByIds(ids: readonly string[]): Promise<Product[]> {
    const { data } = await catalog();
    return ids.flatMap((id) => data.products.find((product) => product.id === id) ?? []);
  },

  async getIngredients(product: Product): Promise<Ingredient[]> {
    const { ingredientsOf } = await catalog();
    return ingredientsOf(product);
  },
};
