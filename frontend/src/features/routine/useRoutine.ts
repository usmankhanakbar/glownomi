"use client";

import { useEffect, useState } from "react";
import { DEFAULT_ROUTINE_DATA, localDateOf, parseRoutineData, type RoutineData } from "@/data/routines";
import type { WriteResult } from "@/lib/storage/saved-data";
import { updateSavedData, useSavedDataStatus } from "@/lib/storage/useSavedData";

export type RoutineState =
  | { state: "loading" }
  | { state: "unreadable" }
  | { state: "ready"; data: RoutineData; canSave: boolean };

export function useRoutine(): RoutineState {
  const status = useSavedDataStatus();
  switch (status.state) {
    case "loading":
      return { state: "loading" };
    case "invalid":
    case "newer":
      return { state: "unreadable" };
    case "unavailable":
      return { state: "ready", data: structuredClone(DEFAULT_ROUTINE_DATA), canSave: false };
    case "empty":
      return { state: "ready", data: structuredClone(DEFAULT_ROUTINE_DATA), canSave: true };
    case "ready": {
      const data = parseRoutineData(status.saved.data.routine);
      return data ? { state: "ready", data, canSave: true } : { state: "unreadable" };
    }
  }
}

// Applies the change to the routine data as stored now and saves it in one write, keeping every other slice
// (such as shelves) exactly as it was. A failed write leaves storage unchanged.
export function updateRoutine(change: (data: RoutineData) => RoutineData): WriteResult {
  return updateSavedData((saved) => {
    const current = parseRoutineData(saved.routine);
    return current ? { ...saved, routine: change(current) } : null;
  });
}

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

// Saves a change; `done` is the confirmation to show. Returns false when the browser refused the write.
export type Save = (change: (data: RoutineData) => RoutineData, done?: string) => boolean;

// Today's local calendar date, refreshed at the next local midnight (a 23- or 25-hour day on DST changes).
export function useLocalDate(): string {
  const [date, setDate] = useState(() => localDateOf());
  useEffect(() => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(() => setDate(localDateOf()), midnight.getTime() - now.getTime() + 100);
    return () => clearTimeout(timer);
  }, [date]);
  return date;
}

// Moves focus after React has re-rendered, for controls that are replaced or moved by an action.
export const focusLater = (...ids: string[]) =>
  requestAnimationFrame(() => {
    const target = ids
      .map((id) => document.getElementById(id))
      .find((el): el is HTMLElement => el !== null && !(el as HTMLButtonElement).disabled);
    target?.focus();
  });
