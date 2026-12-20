import { describe, expect, it } from "vitest";
import { wrapText } from "@/features/routine/export-image";

const measure = (text: string) => text.length * 10; // every character is 10px wide

describe("wrapping text for the exported image", () => {
  it("keeps text that fits on one line", () => {
    expect(wrapText("Glow routine", 200, measure, 2)).toEqual(["Glow routine"]);
  });

  it("wraps between words", () => {
    expect(wrapText("Morning glow routine", 120, measure, 3)).toEqual(["Morning glow", "routine"]);
  });

  it("breaks a word that is longer than a line", () => {
    expect(wrapText("abcdefghijkl", 50, measure, 5)).toEqual(["abcde", "fghij", "kl"]);
  });

  it("ends with an ellipsis when a long title runs out of lines", () => {
    expect(wrapText("one two three four", 80, measure, 2)).toEqual(["one two", "three…"]);
    const lines = wrapText("x".repeat(70), 100, measure, 3);
    expect(lines).toHaveLength(3);
    expect(lines.every((line) => measure(line) <= 100)).toBe(true);
    expect(lines[2].endsWith("…")).toBe(true);
  });

  it("returns no lines for blank text", () => {
    expect(wrapText("   ", 100, measure, 2)).toEqual([]);
  });
});
