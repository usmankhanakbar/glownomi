"use client";

import { useSyncExternalStore } from "react";
import {
  clearSavedData,
  getBrowserStorage,
  isWritable,
  readSavedData,
  STORAGE_KEY,
  STORAGE_VERSION,
  statusFromRaw,
  writeSavedData,
  type SavedDataStatus,
  type WriteResult,
} from "./saved-data";
import { schedulePush, startServerSync } from "./server-sync";

const LOADING: SavedDataStatus = { state: "loading" };
const UNAVAILABLE: SavedDataStatus = { state: "unavailable" };
const listeners = new Set<() => void>();
let writable: boolean | undefined; // probed once per page load
let cache: { raw: string | null; status: SavedDataStatus } | undefined;

function getSnapshot(): SavedDataStatus {
  const storage = getBrowserStorage();
  if (!storage) return UNAVAILABLE;
  writable ??= isWritable(storage);
  if (!writable) return UNAVAILABLE;
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return UNAVAILABLE;
  }
  if (!cache || cache.raw !== raw) cache = { raw, status: statusFromRaw(raw) };
  return cache.status;
}

const notifyAll = () => listeners.forEach((listener) => listener());

function subscribe(onChange: () => void) {
  startServerSync(notifyAll); // mirrors saved data to the signed-in account when the API is on; no-op otherwise
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) onChange(); // another tab changed or cleared saved data
  };
  listeners.add(onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

// The server render and hydration see "loading"; the browser's real state is read afterwards, so markup always matches.
export function useSavedDataStatus(): SavedDataStatus {
  return useSyncExternalStore(subscribe, getSnapshot, () => LOADING);
}

// Reads the saved data as it is now, applies one change and writes it back with a single setItem.
// Returning null from the change, or unreadable data, means nothing is written.
export function updateSavedData(
  change: (data: Record<string, unknown>) => Record<string, unknown> | null,
): WriteResult {
  const storage = getBrowserStorage();
  const current = readSavedData(storage);
  if (current.state === "unavailable") return "unavailable";
  if (current.state !== "ready" && current.state !== "empty") return "blocked";
  const next = change(current.state === "ready" ? current.saved.data : {});
  const result = next ? writeSavedData(storage, { version: STORAGE_VERSION, data: next }) : "blocked";
  notifyAll();
  if (result === "ok") schedulePush();
  return result;
}

export function resetSavedData(): WriteResult {
  const result = clearSavedData(getBrowserStorage());
  notifyAll();
  if (result === "ok") schedulePush(); // a reset on a signed-in browser resets the account's copy too
  return result;
}
