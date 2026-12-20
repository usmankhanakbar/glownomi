import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeProfile, EMPTY_PROFILE, hasPreferences, parseBeautyProfile } from "@/data/profile";
import { DEFAULT_SHELVES } from "@/data/shelves";
import { saveBeautyProfile } from "@/features/account/BeautyPreferences";
import { STORAGE_KEY, statusFromRaw } from "@/lib/storage/saved-data";
import {
  contactErrors,
  isEmail,
  newPasswordErrors,
  passwordStrength,
  RESET_DEMO_CODE,
  resetErrors,
  signInErrors,
  signUpErrors,
} from "@/lib/validation";

// Fictional test values only.
const GOOD = "glow-Demo-2026!";

describe("demo form validation", () => {
  it("accepts ordinary email addresses and rejects incomplete ones", () => {
    expect(["demo@example.com", " a.b@sub.example.org "].map(isEmail)).toEqual([true, true]);
    expect(["", "demo", "demo@", "demo@example", "de mo@example.com"].map(isEmail)).toEqual([false, false, false, false, false]);
  });

  it("rates passwords against the four demo rules", () => {
    expect(passwordStrength("")).toMatchObject({ score: 0, label: "" });
    expect(passwordStrength("short")).toMatchObject({ label: "Weak" });
    expect(passwordStrength("longenoughpassword1")).toMatchObject({ score: 3, label: "Fair", missing: ["A symbol, such as ! or #"] });
    expect(passwordStrength(GOOD)).toEqual({ score: 4, label: "Strong", missing: [] });
  });

  it("checks sign-in, sign-up and reset fields", () => {
    expect(signInErrors("", "")).toEqual({ email: expect.any(String), password: "Enter your password." });
    expect(signInErrors("demo@example.com", "anything")).toEqual({});
    expect(Object.keys(signUpErrors("", "x", "short", "other"))).toEqual(["name", "email", "password", "confirm"]);
    expect(signUpErrors("Sam Sample", "demo@example.com", GOOD, GOOD)).toEqual({});
    expect(newPasswordErrors(GOOD, `${GOOD}x`)).toEqual({ confirm: "The two passwords don’t match." });
    expect(resetErrors("000000", GOOD, GOOD)).toHaveProperty("code");
    expect(resetErrors(` ${RESET_DEMO_CODE} `, GOOD, GOOD)).toEqual({});
  });

  it("checks the contact form, including message length", () => {
    const ok = { name: "Sam Sample", email: "demo@example.com", topic: "Accessibility", message: "A message that is long enough." };
    expect(contactErrors(ok)).toEqual({});
    expect(contactErrors({ ...ok, topic: "Made up" })).toEqual({ topic: "Choose a topic." });
    expect(contactErrors({ ...ok, message: "Too short" }).message).toBe("Write at least 20 characters (9 so far).");
    expect(contactErrors({ ...ok, message: "x".repeat(1001) }).message).toBe("Keep your message to 1,000 characters.");
  });
});

describe("beauty profile", () => {
  it("keeps only documented fields and known choices", () => {
    expect(parseBeautyProfile(undefined)).toEqual(EMPTY_PROFILE);
    expect(parseBeautyProfile("broken")).toBeNull();
    const read = parseBeautyProfile({
      skinType: "dry",
      concerns: ["dryness", "made-up"],
      avoid: ["kaolin", 3],
      interests: ["sun-care", "sun-care"],
      email: "demo@example.com",
    });
    expect(read).toEqual({ skinType: "dry", concerns: ["dryness"], avoid: ["kaolin"], interests: ["sun-care"] });
    expect(parseBeautyProfile({ skinType: "glass", concerns: "dryness" })).toEqual(EMPTY_PROFILE);
  });

  it("is summarised in a fixed order, with 'Not set' for empty parts", () => {
    expect(hasPreferences(EMPTY_PROFILE)).toBe(false);
    const profile = { skinType: "oily" as const, concerns: [], avoid: ["kaolin", "water"], interests: [] };
    expect(hasPreferences(profile)).toBe(true);
    expect(describeProfile(profile)).toEqual([
      { label: "Skin type", value: "Oily" },
      { label: "Concerns", value: "Not set" },
      { label: "Ingredients to avoid", value: "Water, Kaolin" },
      { label: "Interests", value: "Not set" },
    ]);
  });
});

describe("saving the beauty profile", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("keeps every other saved slice exactly as it was", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, data: { shelves: DEFAULT_SHELVES, recentComparisons: [] } }));
    const profile = { skinType: "dry" as const, concerns: [], avoid: [], interests: ["masks"] };
    expect(saveBeautyProfile(profile)).toBe("ok");
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) as string).data).toEqual({
      shelves: DEFAULT_SHELVES,
      recentComparisons: [],
      beautyProfile: profile,
    });
  });

  it("leaves storage unchanged when the write fails, and reports a slice it can't read", () => {
    saveBeautyProfile(EMPTY_PROFILE);
    const raw = localStorage.getItem(STORAGE_KEY);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(saveBeautyProfile({ ...EMPTY_PROFILE, interests: ["masks"] })).toBe("quota");
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(statusFromRaw(JSON.stringify({ version: 1, data: { beautyProfile: [] } })).state).toBe("invalid");
  });
});
