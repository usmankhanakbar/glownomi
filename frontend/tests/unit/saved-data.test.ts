import { describe, expect, it } from "vitest";
import {
  clearSavedData,
  isWritable,
  readSavedData,
  STORAGE_KEY,
  statusFromRaw,
  writeSavedData,
} from "@/lib/storage/saved-data";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const items = new Map(Object.entries(initial));
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => {
      items.delete(key);
    },
    setItem: (key, value) => {
      items.set(key, String(value));
    },
  };
}

const blocked = () => new DOMException("Storage is blocked", "SecurityError");
const full = () => new DOMException("Storage is full", "QuotaExceededError");
const empty = { version: 1, data: {} } as const;

describe("reading saved data", () => {
  it("reports empty when nothing is saved", () => {
    expect(readSavedData(memoryStorage())).toEqual({ state: "empty" });
  });

  it("reads a valid version 1 envelope", () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 1, data: { note: "kept" } }) });
    expect(readSavedData(storage)).toEqual({ state: "ready", saved: { version: 1, data: { note: "kept" } } });
  });

  it.each([
    ["malformed JSON", "{not json"],
    ["a JSON array", "[]"],
    ["a plain string", '"hello"'],
    ["a missing version", '{"data":{}}'],
    ["a fractional version", '{"version":1.5,"data":{}}'],
    ["an unknown older version", '{"version":0,"data":{}}'],
    ["data that is not an object", '{"version":1,"data":[]}'],
  ])("treats %s as invalid", (_label, raw) => {
    expect(statusFromRaw(raw)).toEqual({ state: "invalid" });
  });

  it("recognises data saved by a newer version", () => {
    expect(statusFromRaw('{"version":3,"data":{}}')).toEqual({ state: "newer", version: 3 });
  });

  it("reports unavailable when storage is missing or blocks reads", () => {
    const storage = memoryStorage();
    storage.getItem = () => {
      throw blocked();
    };
    expect(readSavedData(storage)).toEqual({ state: "unavailable" });
    expect(readSavedData(null)).toEqual({ state: "unavailable" });
  });
});

describe("writing saved data", () => {
  it("saves an envelope that reads back unchanged", () => {
    const storage = memoryStorage();
    expect(writeSavedData(storage, { version: 1, data: { note: "kept" } })).toBe("ok");
    expect(readSavedData(storage)).toEqual({ state: "ready", saved: { version: 1, data: { note: "kept" } } });
  });

  it.each([
    ["unreadable", "{not json"],
    ["newer", '{"version":2,"data":{}}'],
  ])("refuses to overwrite %s data", (_label, raw) => {
    const storage = memoryStorage({ [STORAGE_KEY]: raw });
    expect(writeSavedData(storage, empty)).toBe("blocked");
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);
  });

  it("reports a full storage quota", () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw full();
    };
    expect(writeSavedData(storage, empty)).toBe("quota");
  });

  it("reports other write failures as unavailable", () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw blocked();
    };
    expect(writeSavedData(storage, empty)).toBe("unavailable");
    expect(writeSavedData(null, empty)).toBe("unavailable");
  });
});

describe("resetting and probing storage", () => {
  it("removes only GlowNomi's saved data, including unreadable data", () => {
    const storage = memoryStorage({ [STORAGE_KEY]: "{not json", other: "kept" });
    expect(clearSavedData(storage)).toBe("ok");
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(storage.getItem("other")).toBe("kept");
  });

  it("reports when a reset is blocked", () => {
    const storage = memoryStorage({ [STORAGE_KEY]: "{not json" });
    storage.removeItem = () => {
      throw blocked();
    };
    expect(clearSavedData(storage)).toBe("unavailable");
    expect(clearSavedData(null)).toBe("unavailable");
  });

  it("detects storage that can't be written and leaves no probe behind", () => {
    const writable = memoryStorage();
    expect(isWritable(writable)).toBe(true);
    expect(writable.length).toBe(0);

    const readOnly = memoryStorage();
    readOnly.setItem = () => {
      throw full();
    };
    expect(isWritable(readOnly)).toBe(false);
  });
});
