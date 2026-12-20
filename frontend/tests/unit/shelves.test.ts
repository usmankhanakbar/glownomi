import { describe, expect, it } from "vitest";
import { productRepository } from "@/data/repositories/products";
import {
  addProduct,
  createShelf,
  DEFAULT_SHELVES,
  editShelf,
  moveProducts,
  newShelfId,
  parseShelves,
  removeProducts,
  setItemStatus,
  shelfNameError,
  visibleRows,
  type Shelf,
  type ShelfItem,
} from "@/data/shelves";
import { statusFromRaw } from "@/lib/storage/saved-data";

const catalog = await productRepository.listDetails();
const at = (n: number) => `2026-11-18T10:0${n}:00.000Z`;
const entry = (productId: string, status: ShelfItem["status"], n: number): ShelfItem => ({ productId, status, addedAt: at(n) });
const shelvesWith = (owned: ShelfItem[], wishlist: ShelfItem[] = []): Shelf[] =>
  DEFAULT_SHELVES.map((s) => ({ ...s, items: s.id === "owned" ? owned : s.id === "wishlist" ? wishlist : [] }));
const items = (shelves: Shelf[], id: string) => shelves.find((s) => s.id === id)?.items ?? [];

describe("stored shelves", () => {
  it("start as the four default shelves", () => {
    expect(parseShelves(undefined)?.map((s) => s.name)).toEqual(["Owned", "Wishlist", "Liked", "Disliked"]);
  });

  it("are rejected rather than guessed when malformed", () => {
    expect(parseShelves("broken")).toBeNull();
    expect(parseShelves([{ id: "owned", name: "Owned", items: [{ productId: "a", status: "lost", addedAt: at(1) }] }])).toBeNull();
    expect(statusFromRaw(JSON.stringify({ version: 1, data: { shelves: "broken" } }))).toEqual({ state: "invalid" });
  });

  it("drop duplicate entries and restore a missing default shelf", () => {
    const raw = [{ id: "owned", name: "Owned", items: [entry("daily-dew", "in-use", 1), entry("daily-dew", "empty", 2)] }];
    const parsed = parseShelves(raw);
    expect(items(parsed ?? [], "owned")).toEqual([entry("daily-dew", "in-use", 1)]);
    expect(parsed?.map((s) => s.id)).toEqual(["owned", "wishlist", "liked", "disliked"]);
  });
});

describe("shelf changes", () => {
  it("add a product once per shelf while allowing it on several shelves", () => {
    const first = addProduct(shelvesWith([]), "owned", "daily-dew", at(1));
    const again = addProduct(first.shelves, "owned", "daily-dew", at(2));
    expect([first.added, again.added]).toEqual([true, false]);
    expect(items(again.shelves, "owned")).toHaveLength(1);
    expect(items(addProduct(again.shelves, "wishlist", "daily-dew", at(3)).shelves, "wishlist")).toHaveLength(1);
  });

  it("keep status per shelf entry", () => {
    const shelves = shelvesWith([entry("daily-dew", "unopened", 1)], [entry("daily-dew", "unopened", 1)]);
    const next = setItemStatus(shelves, "owned", "daily-dew", "in-use");
    expect([items(next, "owned")[0].status, items(next, "wishlist")[0].status]).toEqual(["in-use", "unopened"]);
  });

  it("move entries and keep the destination entry when it already has the product", () => {
    const shelves = shelvesWith(
      [entry("daily-dew", "in-use", 1), entry("balance-serum", "empty", 2)],
      [entry("daily-dew", "unopened", 3)],
    );
    const result = moveProducts(shelves, "owned", "wishlist", ["daily-dew", "balance-serum", "not-on-shelf"]);
    expect(result.alreadyThere).toEqual(["daily-dew"]);
    expect(result.moved).toBe(2);
    expect(items(result.shelves, "owned")).toEqual([]);
    expect(items(result.shelves, "wishlist")).toEqual([entry("daily-dew", "unopened", 3), entry("balance-serum", "empty", 2)]);
  });

  it("remove only the chosen entries", () => {
    const shelves = shelvesWith([entry("daily-dew", "in-use", 1), entry("balance-serum", "empty", 2)]);
    expect(items(removeProducts(shelves, "owned", ["daily-dew"]), "owned")).toEqual([entry("balance-serum", "empty", 2)]);
  });

  it("create and edit custom shelves with valid, unique names", () => {
    const shelves = shelvesWith([]);
    expect(shelfNameError(shelves, "  ")).toBe("Enter a shelf name.");
    expect(shelfNameError(shelves, "owned")).toBe("You already have a shelf with that name.");
    expect(shelfNameError(shelves, "x".repeat(41))).toBe("Use 40 characters or fewer.");
    const id = newShelfId(shelves, "Travel Kit!");
    const created = createShelf(shelves, id, " Travel Kit ", "Small sizes");
    expect(created.at(-1)).toEqual({ id: "travel-kit", name: "Travel Kit", description: "Small sizes", kind: "custom", items: [] });
    expect(newShelfId(created, "Travel kit")).toBe("travel-kit-2");
    expect(shelfNameError(created, "Travel Kit", "travel-kit")).toBeNull();
    expect(editShelf(created, "travel-kit", "Trips", "").at(-1)?.name).toBe("Trips");
    expect(editShelf(created, "owned", "Mine", "").find((s) => s.id === "owned")?.name).toBe("Owned");
  });
});

describe("visible rows", () => {
  const shelf: Shelf = {
    ...DEFAULT_SHELVES[0],
    items: [entry("daily-dew", "in-use", 1), entry("balance-serum", "in-use", 2), entry("soft-reset", "empty", 3), entry("retired-product", "unopened", 4)],
  };
  const names = (status: "all" | "in-use", sort: "recent" | "name-asc", query = "") =>
    visibleRows(shelf, catalog, { query, status, sort }).map((row) => row.detail?.product.name ?? "unavailable");

  it("sort by newest first and keep unavailable products visible", () => {
    expect(names("all", "recent")).toEqual(["unavailable", "Soft Reset Cleanser", "Balance Serum", "Daily Dew Moisturizer"]);
  });

  it("filter by status and search by name or brand", () => {
    expect(names("in-use", "name-asc")).toEqual(["Balance Serum", "Daily Dew Moisturizer"]);
    expect(names("all", "name-asc", "kindred")).toEqual(["Daily Dew Moisturizer", "Soft Reset Cleanser"]);
  });
});
