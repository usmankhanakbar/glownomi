import { describe, expect, it } from "vitest";
import { brands, categories, concerns, ingredients, products } from "@/data/fixtures/catalog";
import { productRepository } from "@/data/repositories/products";

const idsOf = (items: readonly { id: string }[]) => new Set(items.map((item) => item.id));

function bySlug(slug: string) {
  const product = products.find((item) => item.slug === slug);
  if (!product) throw new Error(`Missing fixture ${slug}`);
  return product;
}

describe("fictional catalog", () => {
  it("has at least eight products with unique ids and slugs", () => {
    expect(products.length).toBeGreaterThanOrEqual(8);
    expect(new Set(products.map((product) => product.id)).size).toBe(products.length);
    expect(new Set(products.map((product) => product.slug)).size).toBe(products.length);
  });

  it("references only brands, categories, concerns and ingredients that exist", () => {
    const brandIds = idsOf(brands);
    const categoryIds = idsOf(categories);
    const concernIds = idsOf(concerns);
    const ingredientIds = idsOf(ingredients);
    for (const product of products) {
      expect(brandIds.has(product.brandId), product.id).toBe(true);
      expect(categoryIds.has(product.categoryId), product.id).toBe(true);
      for (const concern of product.concerns) expect(concernIds.has(concern), `${product.id}: ${concern}`).toBe(true);
      for (const ingredient of product.ingredients.ids) {
        expect(ingredientIds.has(ingredient), `${product.id}: ${ingredient}`).toBe(true);
      }
    }
  });

  it("covers cleansers, moisturizers, serums, sunscreens, masks and every skin type", () => {
    expect([...new Set(products.map((product) => product.categoryId))].sort()).toEqual([
      "cleanser",
      "mask",
      "moisturizer",
      "serum",
      "sunscreen",
    ]);
    expect([...new Set(products.flatMap((product) => product.skinTypes))].sort()).toEqual([
      "combination",
      "dry",
      "normal",
      "oily",
      "sensitive",
    ]);
  });

  it("gives Daily Dew a partial list of Water, Glycerin and Ceramide NP", async () => {
    const dailyDew = bySlug("daily-dew-moisturizer");
    expect(dailyDew.ingredients.completeness).toBe("partial");
    const names = (await productRepository.getIngredients(dailyDew)).map((ingredient) => ingredient.name);
    expect(names).toEqual(["Water", "Glycerin", "Ceramide NP"]);
  });

  it("leaves Everyday Mineral SPF's ingredients unknown", async () => {
    const spf = bySlug("everyday-mineral-spf");
    expect(spf.ingredients).toEqual({ completeness: "unknown", ids: [] });
    expect(await productRepository.getIngredients(spf)).toEqual([]);
  });

  it("keeps partial ingredient lists non-empty and unknown lists empty", () => {
    for (const product of products) {
      expect(product.ingredients.ids.length > 0, product.id).toBe(product.ingredients.completeness === "partial");
    }
  });

  it("includes a product with no image, price or rating", () => {
    expect(products.some((product) => !product.image && !product.price && !product.rating)).toBe(true);
  });

  it("gives extra gallery images only to products with an image, each showing a different view", () => {
    const withGallery = products.filter((product) => product.additionalImages?.length);
    expect(withGallery.length).toBeGreaterThan(0);
    for (const product of withGallery) {
      expect(product.image, product.id).not.toBeNull();
      const views = [product.image, ...(product.additionalImages ?? [])].map((image) => image?.view ?? "front");
      expect(new Set(views).size, product.id).toBe(views.length);
    }
    // single-image and missing-image products remain
    expect(products.some((product) => product.image && !product.additionalImages)).toBe(true);
    expect(products.some((product) => !product.image && !product.additionalImages)).toBe(true);
  });

  it("marks every price and rating as mock data, with prices in US dollars", () => {
    for (const product of products) {
      if (product.price) expect(product.price).toMatchObject({ currency: "USD", isMock: true });
      if (product.rating) {
        expect(product.rating.isMock).toBe(true);
        expect(product.rating.value).toBeGreaterThanOrEqual(0);
        expect(product.rating.value).toBeLessThanOrEqual(5);
      }
    }
  });
});

describe("product repository", () => {
  it("lists every product, sorted by name", async () => {
    const { items, total } = await productRepository.list();
    expect(total).toBe(products.length);
    const names = items.map((product) => product.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
  });

  it("sorts by price in both directions and puts unpriced products last", async () => {
    const low = (await productRepository.list({ sort: "price-low" })).items;
    const high = (await productRepository.list({ sort: "price-high" })).items;
    const amounts = (items: typeof low) => items.flatMap((product) => (product.price ? [product.price.amount] : []));

    expect(low.at(-1)?.price).toBeNull();
    expect(high.at(-1)?.price).toBeNull();
    expect(amounts(low)).toEqual([...amounts(low)].sort((a, b) => a - b));
    expect(amounts(high)).toEqual([...amounts(high)].sort((a, b) => b - a));
  });

  it("does not reorder the shared catalog when sorting", async () => {
    const before = products.map((product) => product.id);
    await productRepository.list({ sort: "price-high" });
    expect(products.map((product) => product.id)).toEqual(before);
  });

  it("finds a product by slug and returns null for an unknown slug", async () => {
    expect((await productRepository.getBySlug("daily-dew-moisturizer"))?.name).toBe("Daily Dew Moisturizer");
    expect(await productRepository.getBySlug("no-such-product")).toBeNull();
  });

  it("returns products by id in the requested order and skips unknown ids", async () => {
    const found = await productRepository.getByIds(["everyday-mineral-spf", "missing", "daily-dew"]);
    expect(found.map((product) => product.id)).toEqual(["everyday-mineral-spf", "daily-dew"]);
  });
});
