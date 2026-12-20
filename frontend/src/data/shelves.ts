import type { ProductDetail } from "@/data/repositories/products";

export type ShelfStatus = "unopened" | "in-use" | "empty";
export type ShelfItem = { productId: string; status: ShelfStatus; addedAt: string };
export type Shelf = { id: string; name: string; description: string; kind: "default" | "custom"; items: ShelfItem[] };
export type ShelfSort = "recent" | "name-asc" | "name-desc";
export type ShelfRow = { item: ShelfItem; detail: ProductDetail | null };

export const SHELF_STATUSES: readonly { id: ShelfStatus; label: string }[] = [
  { id: "unopened", label: "Unopened" },
  { id: "in-use", label: "In use" },
  { id: "empty", label: "Empty" },
];

export const MAX_SHELF_NAME = 40;
export const MAX_SHELF_DESCRIPTION = 120;

// The prototype's four default shelves. They always exist and can't be renamed.
export const DEFAULT_SHELVES: readonly Shelf[] = [
  { id: "owned", name: "Owned", description: "Products you have at home.", kind: "default", items: [] },
  { id: "wishlist", name: "Wishlist", description: "Products you’d like to try.", kind: "default", items: [] },
  { id: "liked", name: "Liked", description: "Products that worked for you.", kind: "default", items: [] },
  { id: "disliked", name: "Disliked", description: "Products that weren’t for you.", kind: "default", items: [] },
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isStatus = (value: unknown): value is ShelfStatus => SHELF_STATUSES.some((status) => status.id === value);

// Returns null for data it can't trust, so callers report it instead of overwriting the user's shelves.
export function parseShelves(value: unknown): Shelf[] | null {
  if (value === undefined) return DEFAULT_SHELVES.map((shelf) => ({ ...shelf, items: [] }));
  if (!Array.isArray(value)) return null;
  const shelves: Shelf[] = [];
  for (const raw of value) {
    if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.name !== "string" || !Array.isArray(raw.items)) {
      return null;
    }
    if (shelves.some((shelf) => shelf.id === raw.id)) continue;
    const items: ShelfItem[] = [];
    for (const item of raw.items) {
      if (!isRecord(item) || typeof item.productId !== "string" || !isStatus(item.status)) return null;
      if (typeof item.addedAt !== "string") return null;
      if (!items.some((existing) => existing.productId === item.productId)) {
        items.push({ productId: item.productId, status: item.status, addedAt: item.addedAt });
      }
    }
    shelves.push({
      id: raw.id,
      name: raw.name.slice(0, MAX_SHELF_NAME),
      description: typeof raw.description === "string" ? raw.description.slice(0, MAX_SHELF_DESCRIPTION) : "",
      kind: DEFAULT_SHELVES.some((shelf) => shelf.id === raw.id) ? "default" : "custom",
      items,
    });
  }
  for (const shelf of DEFAULT_SHELVES) {
    if (!shelves.some((existing) => existing.id === shelf.id)) shelves.push({ ...shelf, items: [] });
  }
  return shelves;
}

const update = (shelves: Shelf[], id: string, change: (shelf: Shelf) => Shelf) =>
  shelves.map((shelf) => (shelf.id === id ? change(shelf) : shelf));

export function addProduct(shelves: Shelf[], shelfId: string, productId: string, addedAt = new Date().toISOString()) {
  const shelf = shelves.find((item) => item.id === shelfId);
  if (!shelf || shelf.items.some((item) => item.productId === productId)) return { shelves, added: false };
  const entry: ShelfItem = { productId, status: "unopened", addedAt };
  return { shelves: update(shelves, shelfId, (s) => ({ ...s, items: [...s.items, entry] })), added: true };
}

export function removeProducts(shelves: Shelf[], shelfId: string, productIds: readonly string[]) {
  return update(shelves, shelfId, (s) => ({ ...s, items: s.items.filter((item) => !productIds.includes(item.productId)) }));
}

export function setItemStatus(shelves: Shelf[], shelfId: string, productId: string, status: ShelfStatus) {
  return update(shelves, shelfId, (s) => ({
    ...s,
    items: s.items.map((item) => (item.productId === productId ? { ...item, status } : item)),
  }));
}

// Moves entries between shelves. Where the destination already holds a product, its own entry and status win.
export function moveProducts(shelves: Shelf[], fromId: string, toId: string, productIds: readonly string[]) {
  const from = shelves.find((shelf) => shelf.id === fromId);
  const to = shelves.find((shelf) => shelf.id === toId);
  if (!from || !to || fromId === toId) return { shelves, moved: 0, alreadyThere: [] as string[] };
  const moving = from.items.filter((item) => productIds.includes(item.productId));
  const alreadyThere = moving.filter((item) => to.items.some((t) => t.productId === item.productId)).map((i) => i.productId);
  const added = moving.filter((item) => !alreadyThere.includes(item.productId));
  const next = shelves.map((shelf) => {
    if (shelf.id === fromId) return { ...shelf, items: shelf.items.filter((item) => !productIds.includes(item.productId)) };
    if (shelf.id === toId) return { ...shelf, items: [...shelf.items, ...added] };
    return shelf;
  });
  return { shelves: next, moved: moving.length, alreadyThere };
}

export function shelfNameError(shelves: readonly Shelf[], name: string, exceptId?: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Enter a shelf name.";
  if (trimmed.length > MAX_SHELF_NAME) return `Use ${MAX_SHELF_NAME} characters or fewer.`;
  const taken = shelves.some((shelf) => shelf.id !== exceptId && shelf.name.toLowerCase() === trimmed.toLowerCase());
  return taken ? "You already have a shelf with that name." : null;
}

export function newShelfId(shelves: readonly Shelf[], name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "shelf";
  let id = base;
  for (let n = 2; shelves.some((shelf) => shelf.id === id); n += 1) id = `${base}-${n}`;
  return id;
}

export function createShelf(shelves: Shelf[], id: string, name: string, description: string): Shelf[] {
  const shelf: Shelf = {
    id,
    name: name.trim(),
    description: description.trim().slice(0, MAX_SHELF_DESCRIPTION),
    kind: "custom",
    items: [],
  };
  return [...shelves, shelf];
}

export function editShelf(shelves: Shelf[], id: string, name: string, description: string): Shelf[] {
  return update(shelves, id, (shelf) =>
    shelf.kind === "custom"
      ? { ...shelf, name: name.trim(), description: description.trim().slice(0, MAX_SHELF_DESCRIPTION) }
      : shelf,
  );
}

export function visibleRows(
  shelf: Shelf,
  catalog: readonly ProductDetail[],
  { query, status, sort }: { query: string; status: "all" | ShelfStatus; sort: ShelfSort },
): ShelfRow[] {
  const byId = new Map(catalog.map((detail) => [detail.product.id, detail]));
  const needle = query.trim().toLowerCase();
  const name = (row: ShelfRow) => row.detail?.product.name ?? "";
  const rows = shelf.items
    .map((item) => ({ item, detail: byId.get(item.productId) ?? null }))
    .filter((row) => status === "all" || row.item.status === status)
    .filter((row) => !needle || `${name(row)} ${row.detail?.brand?.name ?? ""}`.toLowerCase().includes(needle));
  const order: Record<ShelfSort, (a: ShelfRow, b: ShelfRow) => number> = {
    recent: (a, b) => b.item.addedAt.localeCompare(a.item.addedAt),
    "name-asc": (a, b) => name(a).localeCompare(name(b), "en"),
    "name-desc": (a, b) => name(b).localeCompare(name(a), "en"),
  };
  return rows.sort(order[sort]);
}
