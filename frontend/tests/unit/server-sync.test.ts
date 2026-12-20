import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Saved-data sync against a fake /api/v1/me/saved-data that checks revisions like the Django API does.
// Each "browser" is a fresh copy of the modules (vi.resetModules) with its own localStorage contents.

const KEY = "glownomi:saved-data";
const server = { revision: 0, data: {} as Record<string, unknown>, puts: 0, conflicts: 0 };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function fakeApi(url: string, init: RequestInit = {}) {
  const method = init.method ?? "GET";
  if (url.startsWith("/api/v1/auth/csrf")) {
    document.cookie = "csrftoken=abc";
    return json(200, {});
  }
  if (url === "/api/v1/auth/session") return json(200, { authenticated: true, user: { id: 7, name: "A", email: "a@b.co" } });
  if (url === "/api/v1/me/saved-data" && method === "GET") return json(200, { version: 1, data: server.data, revision: server.revision });
  if (url === "/api/v1/me/saved-data" && method === "PUT") {
    const body = JSON.parse(String(init.body));
    if (body.baseRevision !== undefined && body.baseRevision !== server.revision) {
      server.conflicts++;
      return json(409, { message: "conflict", code: "conflict", errors: {}, current: { version: 1, data: server.data, revision: server.revision } });
    }
    server.puts++;
    server.revision++;
    server.data = body.data;
    return json(200, { version: 1, data: server.data, revision: server.revision });
  }
  return json(404, { message: "Not found" });
}

const shelvesWith = (...ids: string[]) => ({
  shelves: [{ id: "owned", name: "Owned", description: "", kind: "default",
    items: ids.map((productId) => ({ productId, status: "unopened", addedAt: "2026-12-01T00:00:00.000Z" })) }],
});
const local = () => JSON.parse(localStorage.getItem(KEY) ?? "null")?.data;
// Real timers: the sync debounces uploads by 400 ms, and fetch/Response resolve on the real event loop.
const settle = () => new Promise((resolve) => setTimeout(resolve, 700));

async function openBrowser(contents: Record<string, string>) {
  localStorage.clear();
  for (const [k, v] of Object.entries(contents)) localStorage.setItem(k, v);
  vi.resetModules();
  const sync = await import("@/lib/storage/server-sync");
  const saved = await import("@/lib/storage/saved-data");
  const onChange = vi.fn();
  sync.startServerSync(onChange);
  await settle();
  return { sync, saved, onChange };
}

describe("server sync", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_GLOWNOMI_API", "on");
    vi.stubGlobal("fetch", vi.fn(fakeApi));
    Object.assign(server, { revision: 0, data: {}, puts: 0, conflicts: 0 });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("uploads this browser's data when the account has none, and a new browser adopts it", async () => {
    await openBrowser({ [KEY]: JSON.stringify({ version: 1, data: shelvesWith("daily-dew") }) });
    expect(server.data).toEqual(shelvesWith("daily-dew"));
    const other = await openBrowser({});
    expect(local()).toEqual(shelvesWith("daily-dew"));
    expect(other.onChange).toHaveBeenCalled();
  });

  it("takes the account's newer copy when a stale write is refused", async () => {
    server.data = shelvesWith("a");
    server.revision = 5;
    const browser = await openBrowser({});
    server.data = shelvesWith("b"); // another device saved meanwhile
    server.revision = 6;
    browser.saved.writeSavedData(localStorage, { version: 1, data: shelvesWith("mine") });
    browser.sync.schedulePush();
    await settle();
    expect(server.conflicts).toBe(1);
    expect(local()).toEqual(shelvesWith("b"));
  });

  it("never overwrites unreadable local data and forgets only the local copy on sign-out", async () => {
    server.data = shelvesWith("a");
    server.revision = 2;
    await openBrowser({ [KEY]: "{not json" });
    expect(localStorage.getItem(KEY)).toBe("{not json");
    const browser = await openBrowser({});
    expect(local()).toEqual(shelvesWith("a"));
    browser.sync.forgetLocalCopy();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(server.data).toEqual(shelvesWith("a"));
  });
});
