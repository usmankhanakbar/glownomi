import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkComparison,
  comparisonHref,
  MAX_RECENT,
  parseRecent,
  recordComparison,
  similarComparisons,
  withViewed,
  type RecentComparison,
} from "@/data/comparisons";
import { curatedComparisons, products } from "@/data/fixtures/catalog";
import { productRepository, type ProductDetail } from "@/data/repositories/products";
import { DEFAULT_ROUTINE_DATA } from "@/data/routines";
import { DEFAULT_SHELVES } from "@/data/shelves";
import { ProductIngredients } from "@/features/products/IngredientList";
import { STORAGE_KEY, statusFromRaw } from "@/lib/storage/saved-data";
import { updateSavedData } from "@/lib/storage/useSavedData";

afterEach(cleanup);

let catalog: ProductDetail[];
beforeAll(async () => {
  catalog = await productRepository.listDetails();
});
const detail = (id: string) => catalog.find((d) => d.product.id === id) as ProductDetail;
const at = (minute: number) => `2026-11-18T10:${String(minute).padStart(2, "0")}:00.000Z`;

describe("checking a comparison", () => {
  it("accepts two different catalog products in the order given", () => {
    const view = checkComparison(catalog, "daily-dew", "balance-serum");
    expect(view.state === "ok" && [view.first.product.id, view.second.product.id]).toEqual(["daily-dew", "balance-serum"]);
  });

  it("recognises the same product twice and unknown ids, keeping a known product to recover with", () => {
    expect(checkComparison(catalog, "daily-dew", "daily-dew")).toMatchObject({ state: "same", product: { product: { id: "daily-dew" } } });
    const one = checkComparison(catalog, "nope", "daily-dew");
    expect(one).toMatchObject({ state: "unknown", unknownIds: ["nope"] });
    expect(one.state === "unknown" && one.known.map((d) => d.product.id)).toEqual(["daily-dew"]);
    expect(checkComparison(catalog, "x", "x")).toMatchObject({ state: "unknown", unknownIds: ["x"], known: [] });
    expect(checkComparison(catalog, "x", "y")).toMatchObject({ state: "unknown", unknownIds: ["x", "y"] });
  });

  it("builds encoded links", () => {
    expect(comparisonHref("daily-dew", "balance-serum")).toBe("/compare/daily-dew/balance-serum");
    expect(comparisonHref("a b", "c/d")).toBe("/compare/a%20b/c%2Fd");
  });
});

describe("recent comparisons", () => {
  it("treat A/B and B/A as one entry, newest first in the order last viewed", () => {
    let list = recordComparison([], "a", "b", at(1));
    list = recordComparison(list, "c", "d", at(2));
    list = recordComparison(list, "b", "a", at(3));
    expect(list).toEqual([
      { firstId: "b", secondId: "a", viewedAt: at(3) },
      { firstId: "c", secondId: "d", viewedAt: at(2) },
    ]);
  });

  it(`keep the ${MAX_RECENT} most recent`, () => {
    let list: RecentComparison[] = [];
    for (let i = 0; i < MAX_RECENT + 2; i++) list = recordComparison(list, `p${i}`, "q", at(i));
    expect(list.map((r) => r.firstId)).toEqual(["p7", "p6", "p5", "p4", "p3", "p2"]);
  });

  it("read back leniently: unreadable entries are dropped, but a slice that isn't a list is reported", () => {
    expect(parseRecent(undefined)).toEqual([]);
    expect(parseRecent({})).toBeNull();
    const kept = { firstId: "a", secondId: "b", viewedAt: at(1) };
    const messy = [kept, null, { firstId: "a" }, { firstId: "c", secondId: "c", viewedAt: at(2) }, { firstId: "b", secondId: "a", viewedAt: at(3) }];
    expect(parseRecent(messy)).toEqual([kept]);
    expect(statusFromRaw(JSON.stringify({ version: 1, data: { recentComparisons: "broken" } })).state).toBe("invalid");
    expect(statusFromRaw(JSON.stringify({ version: 1, data: { recentComparisons: [null] } })).state).toBe("ready");
  });
});

describe("recording a viewed comparison", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("keeps every other saved slice exactly as it was", () => {
    const others = { shelves: DEFAULT_SHELVES, routine: DEFAULT_ROUTINE_DATA };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, data: others }));
    expect(updateSavedData((data) => withViewed(data, "a", "b", at(1)))).toBe("ok");
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) as string);
    expect(saved.data).toEqual({ ...others, recentComparisons: [{ firstId: "a", secondId: "b", viewedAt: at(1) }] });
  });

  it("leaves storage unchanged when the write fails or the list can't be read", () => {
    updateSavedData((data) => withViewed(data, "a", "b", at(1)));
    const raw = localStorage.getItem(STORAGE_KEY);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(updateSavedData((data) => withViewed(data, "c", "d", at(2)))).toBe("quota");
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(withViewed({ recentComparisons: "broken" }, "a", "b", at(3))).toBeNull();
  });
});

describe("curated comparisons", () => {
  it("pair two different catalog products, each pair once", () => {
    const ids = new Set(products.map((p) => p.id));
    for (const c of curatedComparisons) {
      expect([ids.has(c.firstId), ids.has(c.secondId), c.firstId !== c.secondId]).toEqual([true, true, true]);
    }
    const keys = curatedComparisons.map((c) => [c.firstId, c.secondId].sort().join("|"));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("suggest similar pairs that share a product or a category, never the pair itself", () => {
    const similar = similarComparisons(curatedComparisons, catalog, detail("daily-dew"), detail("featherlight-gel"));
    expect(similar.map((c) => `${c.firstId}/${c.secondId}`)).toEqual(["daily-dew/everyday-mineral-spf"]);
    expect(similarComparisons(curatedComparisons, catalog, detail("balance-serum"), detail("evening-glow"))).toEqual([]);
  });
});

describe("ingredients on product and comparison pages", () => {
  it("come from the same catalog record", async () => {
    const view = checkComparison(catalog, "daily-dew", "everyday-mineral-spf");
    expect(view.state === "ok" && view.first).toEqual(await productRepository.getDetail("daily-dew-moisturizer"));
    expect(view.state === "ok" && view.second).toEqual(await productRepository.getDetail("everyday-mineral-spf"));
  });

  it("show Daily Dew's partial list and say Everyday Mineral SPF's is unavailable", () => {
    render(<ProductIngredients detail={detail("daily-dew")} />);
    expect(screen.getByText("Partial example list.")).toBeTruthy();
    expect(screen.getAllByRole("button").map((b) => b.querySelector("b")?.textContent)).toEqual(["Water", "Glycerin", "Ceramide NP"]);
    cleanup();
    render(<ProductIngredients detail={detail("everyday-mineral-spf")} />);
    expect(screen.getByText("Ingredient information is unavailable")).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});
