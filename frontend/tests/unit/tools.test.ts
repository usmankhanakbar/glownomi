import { beforeAll, describe, expect, it } from "vitest";
import { BILLING, ENTITLEMENTS, PLANS, TBD } from "@/data/premium";
import { productRepository, type ProductDetail } from "@/data/repositories/products";
import { alternativesTo, flagProducts, ingredientsIn, productsListing } from "@/data/tools";

let catalog: ProductDetail[];
beforeAll(async () => {
  catalog = await productRepository.listDetails();
});
const ids = (items: readonly ProductDetail[]) => items.map((d) => d.product.id);

describe("skin tools", () => {
  it("list every ingredient named in an example list, by name", () => {
    expect(ingredientsIn(catalog).map((i) => i.name)).toEqual([
      "Ceramide NP",
      "Glycerin",
      "Kaolin",
      "Niacinamide",
      "Panthenol",
      "Sodium Hyaluronate",
      "Squalane",
      "Water",
    ]);
  });

  it("find the products whose partial list names an ingredient, and those that can't be checked", () => {
    const { listed, unchecked } = productsListing(catalog, "kaolin");
    expect(ids(listed)).toEqual(["quiet-clay"]);
    expect(ids(unchecked)).toEqual(["everyday-mineral-spf"]);
  });

  it("suggest alternatives by category, then by a shared example tag", () => {
    expect(alternativesTo(catalog, "daily-dew")).toEqual({
      sameCategory: [expect.objectContaining({ product: expect.objectContaining({ id: "calm-barrier" }) }), expect.objectContaining({ product: expect.objectContaining({ id: "featherlight-gel" }) })],
      sharedTags: [expect.objectContaining({ product: expect.objectContaining({ id: "cloud-comfort" }) }), expect.objectContaining({ product: expect.objectContaining({ id: "overnight-cushion" }) })],
    });
    expect(alternativesTo(catalog, "not-a-product")).toEqual({ sameCategory: [], sharedTags: [] });
  });

  it("flag mentions without ever calling a product free of an ingredient", () => {
    const result = flagProducts(catalog, ["kaolin", "squalane"]);
    expect(result.flagged.map((f) => [f.detail.product.id, f.matches])).toEqual([
      ["calm-barrier", ["Squalane"]],
      ["featherlight-gel", ["Squalane"]],
      ["quiet-clay", ["Kaolin"]],
    ]);
    expect(ids(result.unchecked)).toEqual(["everyday-mineral-spf"]);
    expect(result.flagged.length + result.noMention.length + result.unchecked.length).toBe(catalog.length);
  });
});

describe("Premium preview", () => {
  it("shows no prices and keeps Reminder Lab's availability open", () => {
    expect([...PLANS.map((p) => p.price), ...BILLING.map((b) => b.price)]).toEqual(["Free", "Price TBD", "Price TBD", "Price TBD"]);
    expect(JSON.stringify([PLANS, BILLING, ENTITLEMENTS])).not.toMatch(/[$€£]\s*\d|\d+\.\d\d/);
    expect(ENTITLEMENTS.find((row) => row.feature === "Reminder Lab")).toEqual({ feature: "Reminder Lab", free: TBD, premium: TBD });
  });
});
