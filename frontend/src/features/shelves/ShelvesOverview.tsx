"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import type { ProductDetail } from "@/data/repositories/products";
import { createShelf, newShelfId, shelfNameError, type Shelf } from "@/data/shelves";
import { ShelfArt } from "./ShelfArt";
import { ShelfCards } from "./ShelfCards";
import { ShelfForm } from "./ShelfForm";
import { updateShelves, useShelves, type ShelvesState } from "./useShelves";
import styles from "./Shelves.module.css";

const TILES = 4;

function NotReady({ state }: { state: ShelvesState }) {
  return (
    <p className={styles.small}>
      {state.state === "loading"
        ? "Loading your shelves…"
        : "Your saved shelves can’t be read. Use the notice at the top of the page to reset saved data."}
    </p>
  );
}

export function ProfileShelves() {
  const state = useShelves();
  return state.state === "ready" ? <ShelfCards shelves={state.shelves} /> : <NotReady state={state} />;
}

// The prototype's shelf cards: four tiles showing the first products saved, then the name and count.
function ShelfGrid({ shelves, catalog }: { shelves: Shelf[]; catalog: ProductDetail[] }) {
  const byId = new Map(catalog.map((detail) => [detail.product.id, detail]));
  return (
    <ul className={styles.grid}>
      {shelves.map((shelf) => (
        <li key={shelf.id}>
          <Link href={`/shelves/${shelf.id}`} className={styles.shelf}>
            <span className={styles.tiles}>
              {Array.from({ length: TILES }, (_, index) => (
                <ShelfArt key={index} detail={byId.get(shelf.items[index]?.productId ?? "")} />
              ))}
            </span>
            <strong>{shelf.name}</strong>
            <small>{shelf.items.length} saved</small>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ShelvesOverview({ catalog }: { catalog: ProductDetail[] }) {
  const state = useShelves();
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<{ id: string; name: string } | null>(null);
  const titleId = useId();

  function create(name: string, description: string): string | null {
    if (state.state !== "ready") return null;
    const problem = shelfNameError(state.shelves, name);
    if (problem) return problem;
    let id = "";
    const result = updateShelves((shelves) => {
      id = newShelfId(shelves, name);
      return createShelf(shelves, id, name, description);
    });
    if (result !== "ok") return "This browser couldn’t save the new shelf, so nothing was changed.";
    setCreated({ id, name: name.trim() });
    setCreating(false);
    return null;
  }

  return (
    <div className={styles.shell}>
      <p className={styles.eyebrow}>Your beauty, organized</p>
      <div className={styles.titleRow}>
        <div>
          <h1 className={styles.title}>Your shelves.</h1>
          <p>Keep your beauty finds together, your way.</p>
        </div>
        <button
          type="button"
          className={styles.primary}
          disabled={state.state !== "ready" || !state.canSave}
          onClick={() => setCreating(true)}
        >
          + New shelf
        </button>
      </div>
      <p role="status" className={created ? styles.message : styles.srOnly}>
        {created ? (
          <>
            Created {created.name}. <Link href={`/shelves/${created.id}`}>Open {created.name}</Link>
          </>
        ) : null}
      </p>
      {state.state === "ready" ? (
        <>
          {state.canSave ? null : <p className={styles.notice}>Saving is off in this browser, so shelves can’t be changed.</p>}
          <ShelfGrid shelves={state.shelves} catalog={catalog} />
        </>
      ) : (
        <NotReady state={state} />
      )}
      <p className={styles.footnote}>Your shelves are saved in this browser. Products shown are examples.</p>
      <Modal open={creating} onClose={() => setCreating(false)} labelledBy={titleId} className={styles.dialog}>
        <button type="button" className={styles.close} aria-label="Close" onClick={() => setCreating(false)}>
          ×
        </button>
        <p className={styles.eyebrow}>Make it yours</p>
        <h2 id={titleId}>Create a shelf</h2>
        <p>Give your collection a name.</p>
        <ShelfForm submitLabel="Create shelf" onSubmit={create} />
      </Modal>
    </div>
  );
}
