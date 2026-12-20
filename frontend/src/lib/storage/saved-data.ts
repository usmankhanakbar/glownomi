import { parseRecent } from "@/data/comparisons";
import { parseBeautyProfile } from "@/data/profile";
import { parseRoutineData } from "@/data/routines";
import { parseShelves } from "@/data/shelves";

// Everything GlowNomi saves lives in one versioned envelope under one localStorage key.
// Version 1 holds validated slices in `data`: `shelves` since Phase 3, `routine` since Phase 4,
// `recentComparisons` since Phase 5 and `beautyProfile` since Phase 6.
// Each slice is optional, so data saved before a slice existed still reads as version 1.

export const STORAGE_KEY = "glownomi:saved-data";
export const STORAGE_VERSION = 1;
const PROBE_KEY = "glownomi:probe";

export type SavedData = { version: typeof STORAGE_VERSION; data: Record<string, unknown> };

export type SavedDataStatus =
  | { state: "loading" } // server render and hydration, before the browser's storage can be read
  | { state: "empty" }
  | { state: "ready"; saved: SavedData }
  | { state: "invalid" } // unreadable; left untouched until the user resets it
  | { state: "newer"; version: number } // written by a newer version; left untouched
  | { state: "unavailable" }; // the browser blocks or disables storage

export type WriteResult = "ok" | "blocked" | "quota" | "unavailable";

const EMPTY: SavedDataStatus = { state: "empty" };
const INVALID: SavedDataStatus = { state: "invalid" };
const UNAVAILABLE: SavedDataStatus = { state: "unavailable" };

export function getBrowserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // reading window.localStorage throws when the browser blocks site data
  }
}

export function isWritable(storage: Storage): boolean {
  try {
    storage.setItem(PROBE_KEY, "1");
    storage.removeItem(PROBE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function statusFromRaw(raw: string | null): SavedDataStatus {
  if (raw === null) return EMPTY;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return INVALID;
  }
  if (!isRecord(value) || !Number.isInteger(value.version)) return INVALID;
  const version = value.version as number;
  if (version > STORAGE_VERSION) return { state: "newer", version };
  if (version !== STORAGE_VERSION || !isRecord(value.data)) return INVALID;
  // Every known slice must be readable too; otherwise the whole entry is reported rather than overwritten.
  if ("shelves" in value.data && parseShelves(value.data.shelves) === null) return INVALID;
  if ("routine" in value.data && parseRoutineData(value.data.routine) === null) return INVALID;
  if ("recentComparisons" in value.data && parseRecent(value.data.recentComparisons) === null) return INVALID;
  if ("beautyProfile" in value.data && parseBeautyProfile(value.data.beautyProfile) === null) return INVALID;
  return { state: "ready", saved: { version: STORAGE_VERSION, data: value.data } };
}

export function readSavedData(storage: Storage | null): SavedDataStatus {
  if (!storage) return UNAVAILABLE;
  try {
    return statusFromRaw(storage.getItem(STORAGE_KEY));
  } catch {
    return UNAVAILABLE;
  }
}

// Refuses to replace data it can't read, so a failed load never destroys what the user saved.
export function writeSavedData(storage: Storage | null, saved: SavedData): WriteResult {
  const current = readSavedData(storage);
  if (!storage || current.state === "unavailable") return "unavailable";
  if (current.state === "invalid" || current.state === "newer") return "blocked";
  return attempt(() => storage.setItem(STORAGE_KEY, JSON.stringify(saved)));
}

export function clearSavedData(storage: Storage | null): WriteResult {
  if (!storage) return "unavailable";
  return attempt(() => storage.removeItem(STORAGE_KEY));
}

export function isQuotaError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")
  );
}

function attempt(action: () => void): WriteResult {
  try {
    action();
    return "ok";
  } catch (error) {
    return isQuotaError(error) ? "quota" : "unavailable";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
