import { api, ApiError, getSession, onSessionChange } from "@/lib/api/client";
import { API_ENABLED } from "@/lib/api/config";
import {
  clearSavedData,
  getBrowserStorage,
  readSavedData,
  STORAGE_KEY,
  STORAGE_VERSION,
  statusFromRaw,
  type SavedData,
} from "./saved-data";

// Keeps the browser's saved-data envelope in step with the signed-in account (GET/PUT /api/v1/me/saved-data).
//
// The browser copy stays the one the app reads and writes, exactly as before; this module only mirrors it:
// - On load (and after sign-in) it compares the account's copy with this browser's. If the account changed
//   since this browser last synced, or the browser never synced with this account, the account's copy wins.
//   If nothing is saved on the account yet, this browser's data is uploaded.
// - After every successful local change it uploads the envelope, sending the revision it last saw. If another
//   device saved in between (409), that newer copy replaces the local one.
// - Unreadable or newer local data is never overwritten, matching saved-data.ts.
// Nothing here runs when the API is off or nobody is signed in.

const META_KEY = "glownomi:sync";
const PUSH_DELAY_MS = 400;

type Meta = { userId: number; revision: number };
type ServerEnvelope = SavedData & { revision: number; updatedAt: string | null };

let notify: () => void = () => {};
let started = false;
let userId: number | null = null;
let initial: Promise<void> | null = null;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
let pushing = false;
let pushAgain = false;

function readMeta(): Meta | null {
  try {
    const raw = getBrowserStorage()?.getItem(META_KEY);
    const value = raw ? (JSON.parse(raw) as Meta) : null;
    return value && Number.isInteger(value.userId) && Number.isInteger(value.revision) ? value : null;
  } catch {
    return null;
  }
}

function writeMeta(meta: Meta | null) {
  try {
    const storage = getBrowserStorage();
    if (meta) storage?.setItem(META_KEY, JSON.stringify(meta));
    else storage?.removeItem(META_KEY);
  } catch {
    // Sync metadata is best-effort; without it the next load simply prefers the account's copy.
  }
}

// Writes the account's copy into this browser, unless the browser holds data it can't read (never overwritten).
function adopt(server: ServerEnvelope): boolean {
  const storage = getBrowserStorage();
  const local = readSavedData(storage);
  if (!storage || local.state === "invalid" || local.state === "newer" || local.state === "unavailable") return false;
  const next = JSON.stringify({ version: STORAGE_VERSION, data: server.data });
  if (statusFromRaw(next).state !== "ready") return false; // the account's copy must pass the same checks
  try {
    if (Object.keys(server.data).length === 0) storage.removeItem(STORAGE_KEY);
    else storage.setItem(STORAGE_KEY, next);
  } catch {
    return false;
  }
  if (userId !== null) writeMeta({ userId, revision: server.revision });
  notify();
  return true;
}

function localData(): Record<string, unknown> | null {
  const local = readSavedData(getBrowserStorage());
  if (local.state === "ready") return local.saved.data;
  if (local.state === "empty") return {};
  return null; // unreadable, newer or unavailable: nothing trustworthy to upload
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function reconcile(id: number) {
  userId = id;
  const server = await api<ServerEnvelope>("me/saved-data");
  const meta = readMeta();
  const data = localData();
  if (server.revision === 0 || Object.keys(server.data).length === 0) {
    if (data && Object.keys(data).length > 0) await push(); // first sync: upload this browser's data
    else writeMeta({ userId: id, revision: server.revision });
  } else if (meta === null || meta.userId !== id || meta.revision !== server.revision) {
    adopt(server); // the account changed elsewhere, or this browser never synced with it
  } else if (data && !same(data, server.data)) {
    await push(); // offline changes made here since the last sync
  }
}

async function push(): Promise<void> {
  if (userId === null) return;
  if (pushing) {
    pushAgain = true;
    return;
  }
  const data = localData();
  if (data === null) return;
  pushing = true;
  try {
    const meta = readMeta();
    const body = { version: STORAGE_VERSION, data, baseRevision: meta?.userId === userId ? meta.revision : undefined };
    const saved = await api<ServerEnvelope>("me/saved-data", { method: "PUT", body });
    writeMeta({ userId, revision: saved.revision });
  } catch (error) {
    if (error instanceof ApiError && error.status === 409 && error.code === "conflict") {
      adopt(error.body.current as ServerEnvelope); // another device saved first: take its copy
    } else if (error instanceof ApiError && error.status === 401) {
      stopForUser();
    } // other failures leave the local copy as it is; the next change retries
  } finally {
    pushing = false;
    if (pushAgain) {
      pushAgain = false;
      void push();
    }
  }
}

function stopForUser() {
  userId = null;
  initial = null;
}

function begin(id: number) {
  if (userId === id && initial) return;
  initial = reconcile(id).catch(() => {
    // The account couldn't be reached: keep working locally; the next change or reload tries again.
  });
}

/** Called once by useSavedData when the first component subscribes. */
export function startServerSync(onChange: () => void): void {
  notify = onChange;
  if (!API_ENABLED || started || typeof window === "undefined") return;
  started = true;
  onSessionChange((session) => {
    if (session?.authenticated && session.user) begin(session.user.id);
    else stopForUser();
  });
  getSession().catch(() => undefined);
}

/** Called after every successful local write. */
export function schedulePush(): void {
  if (!API_ENABLED || userId === null) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    void (initial ?? Promise.resolve()).then(push);
  }, PUSH_DELAY_MS);
}

/** On sign-out: the data lives on the account now, so this browser's copy is removed without touching the account. */
export function forgetLocalCopy(): void {
  clearTimeout(pushTimer);
  stopForUser();
  writeMeta(null);
  clearSavedData(getBrowserStorage());
  notify();
}
