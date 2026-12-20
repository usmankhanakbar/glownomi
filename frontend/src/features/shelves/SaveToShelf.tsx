"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { addProduct, createShelf, MAX_SHELF_NAME, newShelfId, removeProducts, shelfNameError, type Shelf } from "@/data/shelves";
import { updateShelves, useShelves } from "./useShelves";
import styles from "./SaveToShelf.module.css";

type Message = { text: string; shelfId?: string; shelfName?: string };

// Tile icons from the prototype's Save dialog; custom shelves share one.
const ICONS: Record<string, string> = { wishlist: "🎁", owned: "⌂", liked: "♥", disliked: "👎" };
const ORDER = ["wishlist", "owned", "liked", "disliked"];

const inPrototypeOrder = (shelves: readonly Shelf[]) =>
  [...shelves].sort((a, b) => {
    const [x, y] = [ORDER.indexOf(a.id), ORDER.indexOf(b.id)];
    return (x < 0 ? ORDER.length : x) - (y < 0 ? ORDER.length : y);
  });

// Each tile saves or removes straight away, as before; "Create a new shelf" makes one and saves to it.
export function SaveToShelf({ productId }: { productId: string }) {
  const state = useShelves();
  const nameId = useId();
  const [message, setMessage] = useState<Message | null>(null);
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);

  if (state.state !== "ready") {
    return (
      <p className={styles.small}>
        {state.state === "loading" ? "Loading your shelves…" : "Your saved shelves can’t be read right now."}
      </p>
    );
  }

  function toggle(shelf: Shelf, saved: boolean) {
    const result = updateShelves((shelves) =>
      saved ? removeProducts(shelves, shelf.id, [productId]) : addProduct(shelves, shelf.id, productId).shelves,
    );
    if (result !== "ok") setMessage({ text: "This browser couldn’t save the change, so your shelves are unchanged." });
    else if (saved) setMessage({ text: `Removed from ${shelf.name}.` });
    else setMessage({ text: `Saved to ${shelf.name}.`, shelfId: shelf.id, shelfName: shelf.name });
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.state !== "ready") return;
    const name = newName.trim();
    const error = shelfNameError(state.shelves, name);
    setNameError(error);
    if (error) return;
    const id = newShelfId(state.shelves, name);
    const result = updateShelves((shelves) => addProduct(createShelf(shelves, id, name, ""), id, productId).shelves);
    if (result !== "ok") {
      setMessage({ text: "This browser couldn’t save the new shelf, so your shelves are unchanged." });
      return;
    }
    setNewName("");
    setMessage({ text: `Created ${name} and saved to it.`, shelfId: id, shelfName: name });
  }

  return (
    <div role="group" aria-label="Save to shelves">
      <div className={styles.tiles}>
        {inPrototypeOrder(state.shelves).map((shelf) => {
          const saved = shelf.items.some((item) => item.productId === productId);
          return (
            <label key={shelf.id} className={styles.tile}>
              <input type="checkbox" checked={saved} onChange={() => toggle(shelf, saved)} />
              <span className={styles.icon} aria-hidden="true">
                {ICONS[shelf.id] ?? "▣"}
              </span>
              <b>{shelf.name}</b>
            </label>
          );
        })}
      </div>
      <form className={styles.create} onSubmit={create} noValidate>
        <label htmlFor={nameId}>Create a new shelf</label>
        <div className={styles.createRow}>
          <input
            id={nameId}
            value={newName}
            maxLength={MAX_SHELF_NAME}
            placeholder="Shelf name"
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? `${nameId}-error` : undefined}
            onChange={(event) => setNewName(event.target.value)}
          />
          <button type="submit" aria-label="Create shelf and save">
            +
          </button>
        </div>
        {nameError ? (
          <p id={`${nameId}-error`} className={styles.error}>
            {nameError}
          </p>
        ) : null}
      </form>
      <p role="status" className={styles.status}>
        {message ? (
          <>
            {message.text}{" "}
            {message.shelfId ? <Link href={`/shelves/${message.shelfId}`}>View {message.shelfName}</Link> : null}
          </>
        ) : null}
      </p>
    </div>
  );
}
