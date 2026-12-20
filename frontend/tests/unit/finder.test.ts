import { describe, expect, it } from "vitest";
import { productRepository } from "@/data/repositories/products";
import { EMPTY_SESSION, parseFinderSession } from "@/features/finder/finder-session";
import { findProducts, isSearchActive, sortItems, tokenize, type FinderCriteria } from "@/features/finder/search";

const catalog = await productRepository.listDetails();
const blank: FinderCriteria = { query: "", concerns: [], skinTypes: [] };
const names = (criteria: Partial<FinderCriteria>) =>
  findProducts(catalog, { ...blank, ...criteria }).items.map((detail) => detail.product.name);

describe("Finder matching", () => {
  it("splits text into lower-case words", () => {
    expect(tokenize("Dry, SENSITIVE skin!")).toEqual(["dry", "sensitive", "skin"]);
  });

  it("matches names, brands, categories and ingredients without regard to case", () => {
    expect(names({ query: "SERUM" })).toEqual(["Balance Serum", "Evening Glow Serum"]);
    expect(names({ query: "kindred" })).toEqual(["Daily Dew Moisturizer", "Overnight Cushion Mask", "Soft Reset Cleanser"]);
    expect(names({ query: "ceramide" })).toEqual(["Calm Barrier Balm", "Daily Dew Moisturizer"]);
  });

  it("needs every meaningful word to match and skips common words", () => {
    const result = findProducts(catalog, { ...blank, query: "What can help with dry, sensitive skin?" });
    expect(result.commonWords).toEqual(["what", "can", "help", "with", "skin"]);
    expect(result.usedTerms).toEqual(["dry", "sensitive"]);
    expect(result.items.map((detail) => detail.product.name)).toEqual(["Calm Barrier Balm"]);
  });

  it("treats a simple plural like its singular", () => {
    expect(names({ query: "cleansers" })).toEqual(["Cloud Comfort Cleanser", "Soft Reset Cleanser"]);
  });

  it("ignores words no example product mentions, and matches nothing when none are known", () => {
    const vegan = findProducts(catalog, { ...blank, query: "vegan" });
    expect(vegan.unknownTerms).toEqual(["vegan"]);
    expect(vegan.items).toEqual([]);
    const mixed = findProducts(catalog, { ...blank, query: "vegan serum" });
    expect(mixed.unknownTerms).toEqual(["vegan"]);
    expect(mixed.items.map((detail) => detail.product.name)).toEqual(["Balance Serum", "Evening Glow Serum"]);
  });

  it("combines any selected concern with any selected skin type and the words", () => {
    expect(names({ concerns: ["oiliness"] })).toEqual([
      "Balance Serum",
      "Featherlight Oil-Balancing Gel Moisturizer",
      "Quiet Clay Mask",
    ]);
    expect(names({ concerns: ["dryness"], skinTypes: ["normal"] })).toEqual([
      "Cloud Comfort Cleanser",
      "Overnight Cushion Mask",
    ]);
    expect(names({ query: "mask", concerns: ["dryness"], skinTypes: ["normal"] })).toEqual(["Overnight Cushion Mask"]);
  });

  it("is only active with a query or a supported filter", () => {
    expect(isSearchActive(blank)).toBe(false);
    expect(isSearchActive({ ...blank, query: "   " })).toBe(false);
    expect(isSearchActive({ ...blank, skinTypes: ["dry"] })).toBe(true);
  });
});

describe("Finder session parsing", () => {
  it("restores a valid session", () => {
    const session = { version: 1, query: "serum", concerns: ["dryness"], skinTypes: ["normal"], tab: "products" };
    expect(parseFinderSession(JSON.stringify(session))).toEqual(session);
  });

  it("keeps only known values and caps the query length", () => {
    const raw = JSON.stringify({
      version: 1,
      query: "x".repeat(500),
      concerns: ["dryness", "made-up", "dryness"],
      skinTypes: ["scaly", "oily"],
      tab: "secret",
    });
    expect(parseFinderSession(raw)).toEqual({
      version: 1,
      query: "x".repeat(200),
      concerns: ["dryness"],
      skinTypes: ["oily"],
      tab: "analysis",
    });
  });

  it.each(["{not json", "[]", "null", '"text"', '{"version":2,"query":"x"}'])("falls back to empty for %s", (raw) => {
    expect(parseFinderSession(raw)).toEqual(EMPTY_SESSION);
  });

  it("never carries context fields or photos, even if they were written", () => {
    const raw = JSON.stringify({ version: 1, query: "q", gender: "Woman", ageRange: "25–34", photo: "blob:x" });
    expect(Object.keys(parseFinderSession(raw)).sort()).toEqual(["concerns", "query", "skinTypes", "tab", "version"]);
  });
});

describe("product details", () => {
  it("resolves brand, category, concerns and ingredients from the one catalog", async () => {
    const detail = await productRepository.getDetail("daily-dew-moisturizer");
    expect(detail?.brand?.name).toBe("Kindred Botanics");
    expect(detail?.category?.name).toBe("Moisturizer");
    expect(detail?.concerns.map((concern) => concern.label)).toEqual(["Dryness"]);
    expect(detail?.ingredients.map((ingredient) => ingredient.name)).toEqual(["Water", "Glycerin", "Ceramide NP"]);
    expect(await productRepository.getDetail("no-such-product")).toBeNull();
  });

  it("lists every product's details, sorted by name", async () => {
    const names = catalog.map((detail) => detail.product.name);
    expect(names).toHaveLength(10);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
  });
});

describe("result sort", () => {
  it("sorts by price both ways with unpriced products last, by name, and keeps the suggested order", async () => {
    const details = await productRepository.listDetails();
    const names = (sort: Parameters<typeof sortItems>[1]) => sortItems(details, sort).map((d) => d.product.name);
    const prices = (sort: Parameters<typeof sortItems>[1]) => sortItems(details, sort).map((d) => d.product.price?.amount);

    expect(names("suggested")).toEqual(details.map((d) => d.product.name));
    expect(names("name")).toEqual([...names("name")].sort((a, b) => a.localeCompare(b)));
    const low = prices("price-asc");
    const high = prices("price-desc");
    expect(low.at(-1)).toBeUndefined();
    expect(high.at(-1)).toBeUndefined();
    const pricedLow = low.filter((p) => p !== undefined);
    expect(pricedLow).toEqual([...pricedLow].sort((a, b) => a - b));
    expect(high.filter((p) => p !== undefined)).toEqual([...pricedLow].reverse());
    expect(details.map((d) => d.product.id)).toEqual((await productRepository.listDetails()).map((d) => d.product.id));
  });
});
