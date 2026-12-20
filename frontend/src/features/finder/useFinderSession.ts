"use client";

import { useSyncExternalStore } from "react";
import { EMPTY_SESSION, parseFinderSession, type FinderSession } from "./finder-session";

const KEY = "glownomi:finder-session";
const listeners = new Set<() => void>();
let current: FinderSession | null = null; // this page's copy; it also covers blocked sessionStorage
let restored: { raw: string | null; session: FinderSession } | undefined;

function tabStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function getSnapshot(): FinderSession {
  if (current) return current;
  let raw: string | null = null;
  try {
    raw = tabStorage()?.getItem(KEY) ?? null;
  } catch {
    // Blocked storage: start empty; the search still works until the page is reloaded.
  }
  if (!restored || restored.raw !== raw) restored = { raw, session: parseFinderSession(raw) };
  return restored.session;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

function publish(next: FinderSession, write: (storage: Storage) => void) {
  current = next;
  try {
    const storage = tabStorage();
    if (storage) write(storage);
  } catch {
    // Storage blocked or full: this page keeps working from its own copy.
  }
  listeners.forEach((listener) => listener());
}

// Server render and hydration use the empty session, so markup matches; the tab's saved search appears right after.
export function useFinderSession(): FinderSession {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_SESSION);
}

export function updateFinderSession(change: Partial<Omit<FinderSession, "version">>) {
  const next = { ...getSnapshot(), ...change };
  publish(next, (storage) => storage.setItem(KEY, JSON.stringify(next)));
}

export function clearFinderSession() {
  publish(EMPTY_SESSION, (storage) => storage.removeItem(KEY));
}
