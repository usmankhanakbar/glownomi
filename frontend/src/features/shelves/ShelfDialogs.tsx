"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Modal } from "@/components/ui/Modal";
import type { ProductDetail } from "@/data/repositories/products";
import { MAX_SHELF_NAME, type Shelf } from "@/data/shelves";
import { ShelfArt } from "./ShelfArt";
import { countLabel } from "./ShelfCards";
import styles from "./Shelves.module.css";

// The prototype's shelf icons; shelves the user makes get the list icon.
const ICONS: Record<string, string> = { owned: "⌂", wishlist: "♡", liked: "♥", disliked: "☻" };

type ShellProps = { open: boolean; title: string; onClose: () => void; children: ReactNode };

function ShelfDialog({ open, title, onClose, children }: ShellProps) {
  const titleId = useId();
  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} className={styles.dialog}>
      <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
        ×
      </button>
      <p className={styles.eyebrow}>Your collection</p>
      <h2 id={titleId}>{title}</h2>
      {children}
    </Modal>
  );
}

type AddProps = {
  open: boolean;
  shelf: Shelf;
  catalog: ProductDetail[];
  status: string;
  onAdd: (productId: string) => void;
  onClose: () => void;
};

export function AddProductsDialog({ open, shelf, catalog, status, onAdd, onClose }: AddProps) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = catalog.filter((d) => `${d.product.name} ${d.brand?.name ?? ""}`.toLowerCase().includes(needle));
  return (
    <ShelfDialog open={open} title="Add products" onClose={onClose}>
      <p>Adding to {shelf.name}</p>
      <label className={styles.search}>
        <span aria-hidden="true">⌕</span>
        <input
          type="search"
          value={query}
          placeholder="Search by name or brand"
          aria-label="Search by name or brand"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <p role="status" className={status ? styles.message : styles.srOnly}>
        {status}
      </p>
      {matches.length === 0 ? (
        <p>No products found.</p>
      ) : (
        <ul className={styles.addList} aria-label="Example products">
          {matches.map((detail) => {
            const { id, name } = detail.product;
            const on = shelf.items.some((item) => item.productId === id);
            return (
              <li key={id}>
                <ShelfArt detail={detail} />
                <span className={styles.addText}>
                  <strong>{name}</strong>
                  <small>
                    {detail.brand?.name}
                    {detail.category ? ` · ${detail.category.name}` : ""}
                  </small>
                </span>
                <button type="button" disabled={on} aria-label={on ? `${name} is on this shelf` : `Add ${name}`} onClick={() => onAdd(id)}>
                  {on ? "On shelf" : "Add"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </ShelfDialog>
  );
}

type MoveProps = {
  open: boolean;
  shelf: Shelf;
  others: Shelf[];
  selected: string[];
  onMove: (targetId: string) => void;
  // Creates a shelf with this name and moves the products there; returns the problem to show, if any.
  onMoveToNew: (name: string) => string | null;
  onClose: () => void;
};

export function MoveDialog({ open, shelf, others, selected, onMove, onMoveToNew, onClose }: MoveProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const errorId = useId();
  const alreadyOn = (target: Shelf) => selected.filter((id) => target.items.some((item) => item.productId === id)).length;
  const anyAlreadyOn = others.some((target) => alreadyOn(target) > 0);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = onMoveToNew(name);
    setError(problem ?? "");
    if (!problem) setName("");
  }

  return (
    <ShelfDialog open={open} title={`Move ${countLabel(selected.length)}`} onClose={onClose}>
      <p>Choose a destination. Products will be removed from {shelf.name}.</p>
      <ul className={styles.moveList}>
        {others.map((target) => {
          const here = alreadyOn(target);
          return (
            <li key={target.id}>
              <button type="button" onClick={() => onMove(target.id)}>
                <span aria-hidden="true">{ICONS[target.id] ?? "☰"}</span>
                <strong>
                  {target.name}
                  <small>
                    {countLabel(target.items.length)}
                    {here ? ` · ${here} already here` : ""}
                  </small>
                </strong>
                <i aria-hidden="true">→</i>
              </button>
            </li>
          );
        })}
      </ul>
      {anyAlreadyOn ? (
        <p className={styles.moveNote}>
          Where a product is already on the shelf you choose, moving removes it from {shelf.name} and that shelf keeps its
          own entry and status.
        </p>
      ) : null}
      <form className={styles.form} onSubmit={submit} noValidate>
        <label>
          New shelf name
          <input
            value={name}
            maxLength={MAX_SHELF_NAME}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setError("");
            }}
          />
        </label>
        {error ? (
          <p id={errorId} className={styles.error}>
            {error}
          </p>
        ) : null}
        <button type="submit" className={styles.secondary}>
          Move to a new shelf
        </button>
      </form>
    </ShelfDialog>
  );
}
