"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { StatusMessage } from "@/components/ui/StatusMessage";
import type { ProductDetail } from "@/data/repositories/products";
import {
  addProduct,
  createShelf,
  editShelf,
  moveProducts,
  newShelfId,
  removeProducts,
  setItemStatus,
  SHELF_STATUSES,
  shelfNameError,
  visibleRows,
  type Shelf,
  type ShelfRow,
  type ShelfSort,
  type ShelfStatus,
} from "@/data/shelves";
import { ShelfArt } from "./ShelfArt";
import { countLabel } from "./ShelfCards";
import { AddProductsDialog, MoveDialog } from "./ShelfDialogs";
import { ShelfForm } from "./ShelfForm";
import { updateShelves, useShelves } from "./useShelves";
import styles from "./Shelves.module.css";

const SAVE_FAILED = "This browser couldn’t save the change, so your shelves are unchanged.";
// The prototype's status tabs, in its order.
const STATUS_FILTERS: readonly { id: "all" | ShelfStatus; label: string }[] = [
  { id: "all", label: "All" },
  { id: "in-use", label: "In use" },
  { id: "unopened", label: "Unopened" },
  { id: "empty", label: "Empties" },
];

type Message = { tone: "success" | "info" | "error"; text: string };
type DialogId = "add" | "edit" | "move" | null;

export function ShelfDetail({ shelfId, catalog }: { shelfId: string; catalog: ProductDetail[] }) {
  const state = useShelves();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | ShelfStatus>("all");
  const [sort, setSort] = useState<ShelfSort>("recent");
  const [selecting, setSelecting] = useState(false);
  const [selection, setSelection] = useState<{ key: string; ids: string[] }>({ key: "", ids: [] });
  const [message, setMessage] = useState<Message | null>(null);
  const [dialog, setDialog] = useState<DialogId>(null);
  const [addStatus, setAddStatus] = useState("");
  const [removing, setRemoving] = useState(false);
  const editTitle = useId();

  if (state.state === "loading") return <p className={`${styles.shell} ${styles.small}`}>Loading your shelves…</p>;
  if (state.state === "unreadable") {
    return <p className={styles.shell}>Your saved shelves can’t be read. Use the notice at the top of the page to reset saved data.</p>;
  }
  const shelves = state.shelves;
  const shelf = shelves.find((item) => item.id === shelfId);
  if (!shelf) {
    return (
      <div className={styles.shell}>
        <h1 className={styles.title}>Shelf not found</h1>
        <p>This shelf isn’t saved in this browser. The link may be mistyped, or it was made in another browser.</p>
        <p>
          <Link href="/shelves">See all shelves</Link>
        </p>
      </div>
    );
  }

  const others = shelves.filter((item) => item.id !== shelf.id);
  const rows = visibleRows(shelf, catalog, { query, status, sort });
  const visibleKey = rows.map((row) => row.item.productId).join("|");
  // A selection belongs to the rows it was made on: any change in what's shown clears it.
  const selected = selection.key === visibleKey ? selection.ids : [];
  const nameOf = (id: string) => catalog.find((d) => d.product.id === id)?.product.name ?? "An unavailable product";
  const clearSelection = () => setSelection({ key: "", ids: [] });
  const toggle = (id: string) =>
    setSelection({ key: visibleKey, ids: selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id] });

  function save(change: (current: Shelf[]) => Shelf[], success: string) {
    const ok = updateShelves(change) === "ok";
    setMessage(ok ? { tone: "success", text: success } : { tone: "error", text: SAVE_FAILED });
    return ok;
  }

  // Checks the selection again against the shelf as it is now, in case another tab changed it.
  function stillOnShelf() {
    const ids = selected.filter((id) => shelf?.items.some((item) => item.productId === id));
    if (ids.length === 0) {
      setMessage({ tone: "error", text: "The selected products aren’t on this shelf any more." });
      clearSelection();
      setDialog(null);
    }
    return ids;
  }

  function moveTo(targetId: string, targetName: string, creating = false) {
    if (!shelf) return;
    const ids = stillOnShelf();
    if (ids.length === 0) return;
    const moved = save((current) => {
      const target = creating ? newShelfId(current, targetName) : targetId;
      const withTarget = creating ? createShelf(current, target, targetName, "") : current;
      return moveProducts(withTarget, shelf.id, target, ids).shelves;
    }, `Moved ${countLabel(ids.length)} to ${targetName.trim()}.`);
    if (moved) {
      clearSelection();
      setDialog(null);
    }
  }

  function remove() {
    setRemoving(false);
    if (!shelf) return;
    const ids = stillOnShelf();
    if (ids.length > 0 && save((s) => removeProducts(s, shelf.id, ids), `Removed ${countLabel(ids.length)} from ${shelf.name}.`)) {
      clearSelection();
    }
  }

  // The dialog repeats the outcome, because the page's own message sits behind it.
  function add(productId: string) {
    if (!shelf) return;
    const text = `Added ${nameOf(productId)} to ${shelf.name}.`;
    const ok = save((s) => addProduct(s, shelf.id, productId).shelves, text);
    if (ok) clearSelection();
    setAddStatus(ok ? text : SAVE_FAILED);
  }

  function saveEdit(name: string, description: string) {
    if (!shelf) return null;
    const problem = shelfNameError(shelves, name, shelf.id);
    if (problem) return problem;
    if (!save((s) => editShelf(s, shelf.id, name, description), "Shelf details saved.")) return SAVE_FAILED;
    setDialog(null);
    return null;
  }

  function stopSelecting() {
    setSelecting(false);
    clearSelection();
  }

  return (
    <div className={styles.shell}>
      <nav aria-label="Breadcrumb" className={styles.crumb}>
        <Link href="/shelves">Shelves</Link>
        <span>
          / <span aria-current="page">{shelf.name}</span>
        </span>
      </nav>
      <div className={styles.titleRow}>
        <div>
          <h1 className={styles.title}>{shelf.name}</h1>
          <p>{shelf.description || "Your collection, all in one place."}</p>
        </div>
        <div className={styles.buttons}>
          <button
            type="button"
            className={styles.primary}
            disabled={!state.canSave}
            onClick={() => {
              setAddStatus("");
              setDialog("add");
            }}
          >
            + Add products
          </button>
          {shelf.kind === "custom" ? (
            <button type="button" className={styles.secondary} disabled={!state.canSave} onClick={() => setDialog("edit")}>
              Edit shelf
            </button>
          ) : null}
        </div>
      </div>

      {message ? (
        <div className={styles.message}>
          <StatusMessage tone={message.tone} title={message.text} />
        </div>
      ) : null}
      {state.canSave ? null : <p className={styles.notice}>Saving is off in this browser, so changes can’t be kept.</p>}

      <div className={styles.controls}>
        <label className={styles.search}>
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={query}
            placeholder="Search shelf"
            aria-label="Search shelf"
            onChange={(event) => {
              setQuery(event.target.value);
              clearSelection();
            }}
          />
        </label>
        <select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value as ShelfSort)}>
          <option value="recent">Recent</option>
          <option value="name-asc">Name A–Z</option>
          <option value="name-desc">Name Z–A</option>
        </select>
        <button
          type="button"
          className={styles.secondary}
          aria-pressed={selecting}
          disabled={shelf.items.length === 0}
          onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
        >
          {selecting ? "Done" : "Select"}
        </button>
      </div>

      <div className={styles.tabs} role="group" aria-label="Product status">
        {STATUS_FILTERS.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={status === option.id}
            onClick={() => {
              setStatus(option.id);
              clearSelection();
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className={styles.srOnly} aria-live="polite">
        {rows.length} of {countLabel(shelf.items.length)} shown · {selected.length} selected
      </p>

      {rows.length === 0 ? (
        <div className={styles.empty}>
          <span aria-hidden="true">✳</span>
          <h2>Nothing here yet</h2>
          {shelf.items.length === 0 ? (
            <p>Add a product to this shelf, or save one from a product page.</p>
          ) : (
            <>
              <p>Try another filter or search.</p>
              <button
                type="button"
                className={styles.textButton}
                onClick={() => {
                  setQuery("");
                  setStatus("all");
                  clearSelection();
                }}
              >
                Clear search and status
              </button>
            </>
          )}
        </div>
      ) : (
        <ul className={styles.products}>
          {rows.map((row) => (
            <ProductTile
              key={row.item.productId}
              row={row}
              selecting={selecting}
              checked={selected.includes(row.item.productId)}
              onToggle={() => toggle(row.item.productId)}
              onStatus={(value) => save((s) => setItemStatus(s, shelf.id, row.item.productId, value), "Status updated.")}
            />
          ))}
        </ul>
      )}

      {selecting ? (
        <div className={styles.selectBar} role="group" aria-label="Selected products">
          <span>{selected.length} selected</span>
          <button
            type="button"
            className={styles.textButton}
            disabled={rows.length === 0}
            onClick={() => setSelection({ key: visibleKey, ids: rows.map((row) => row.item.productId) })}
          >
            Select all
          </button>
          <button type="button" className={styles.primary} disabled={selected.length === 0} onClick={() => setDialog("move")}>
            Move to…
          </button>
          <button type="button" className={styles.secondary} disabled={selected.length === 0} onClick={() => setRemoving(true)}>
            Remove
          </button>
        </div>
      ) : null}

      <p className={styles.footnote}>Your shelves are saved in this browser. Products shown are examples.</p>

      <AddProductsDialog
        open={dialog === "add"}
        shelf={shelf}
        catalog={catalog}
        status={addStatus}
        onAdd={add}
        onClose={() => setDialog(null)}
      />
      <MoveDialog
        open={dialog === "move" && selected.length > 0}
        shelf={shelf}
        others={others}
        selected={selected}
        onMove={(targetId) => moveTo(targetId, others.find((item) => item.id === targetId)?.name ?? "")}
        onMoveToNew={(name) => {
          const problem = shelfNameError(shelves, name);
          if (problem) return problem;
          moveTo("", name, true);
          return null;
        }}
        onClose={() => setDialog(null)}
      />
      <Modal open={dialog === "edit"} onClose={() => setDialog(null)} labelledBy={editTitle} className={styles.dialog}>
        <button type="button" className={styles.close} aria-label="Close" onClick={() => setDialog(null)}>
          ×
        </button>
        <p className={styles.eyebrow}>Your collection</p>
        <h2 id={editTitle}>Edit shelf</h2>
        <ShelfForm submitLabel="Save" initial={{ name: shelf.name, description: shelf.description }} onSubmit={saveEdit} />
      </Modal>
      <ConfirmDialog
        open={removing}
        title={`Remove ${countLabel(selected.length)} from ${shelf.name}?`}
        description="Their status on this shelf will be lost. This can’t be undone."
        confirmLabel="Remove"
        tone="danger"
        onCancel={() => setRemoving(false)}
        onConfirm={remove}
      />
    </div>
  );
}

type TileProps = {
  row: ShelfRow;
  selecting: boolean;
  checked: boolean;
  onToggle: () => void;
  onStatus: (status: ShelfStatus) => void;
};

function ProductTile({ row: { item, detail }, selecting, checked, onToggle, onStatus }: TileProps) {
  const name = detail?.product.name ?? "Unavailable product";
  return (
    <li className={styles.product}>
      {selecting ? (
        <label className={styles.check}>
          <input type="checkbox" checked={checked} aria-label={`Select ${name}`} onChange={onToggle} />
        </label>
      ) : null}
      {detail ? (
        <Link href={`/products/${detail.product.slug}`} className={styles.productLink}>
          <ShelfArt detail={detail} />
          <small>{detail.brand?.name}</small>
          <strong>{name}</strong>
        </Link>
      ) : (
        <div className={styles.productLink}>
          <ShelfArt />
          <small>It’s no longer in the example catalog. You can remove it.</small>
          <strong>{name}</strong>
        </div>
      )}
      <label className={styles.status}>
        Status
        <select aria-label={`Status for ${name}`} value={item.status} onChange={(event) => onStatus(event.target.value as ShelfStatus)}>
          {SHELF_STATUSES.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </li>
  );
}
