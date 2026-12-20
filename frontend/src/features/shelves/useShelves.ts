"use client";

import { DEFAULT_SHELVES, parseShelves, type Shelf } from "@/data/shelves";
import type { WriteResult } from "@/lib/storage/saved-data";
import { updateSavedData, useSavedDataStatus } from "@/lib/storage/useSavedData";

export type ShelvesState =
  | { state: "loading" }
  | { state: "unreadable" }
  | { state: "ready"; shelves: Shelf[]; canSave: boolean };

const defaults = () => DEFAULT_SHELVES.map((shelf) => ({ ...shelf, items: [] }));

export function useShelves(): ShelvesState {
  const status = useSavedDataStatus();
  switch (status.state) {
    case "loading":
      return { state: "loading" };
    case "invalid":
    case "newer":
      return { state: "unreadable" };
    case "unavailable":
      return { state: "ready", shelves: defaults(), canSave: false };
    case "empty":
      return { state: "ready", shelves: defaults(), canSave: true };
    case "ready": {
      const shelves = parseShelves(status.saved.data.shelves);
      return shelves ? { state: "ready", shelves, canSave: true } : { state: "unreadable" };
    }
  }
}

// Applies the change to the shelves as stored right now and saves the result in one write.
// If the write fails, storage keeps its previous contents, so no shelf is half-updated.
export function updateShelves(change: (shelves: Shelf[]) => Shelf[]): WriteResult {
  return updateSavedData((data) => {
    const current = parseShelves(data.shelves);
    return current ? { ...data, shelves: change(current) } : null;
  });
}
