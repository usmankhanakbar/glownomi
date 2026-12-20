import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { ProductImage } from "@/components/ui/ProductImage";
import type { MockImage } from "@/data/types";
import { ProductGallery } from "@/features/products/ProductGallery";

afterEach(cleanup);

const front: MockImage = { kind: "illustration", shape: "jar", tone: "#e8d5cc" };
const images: MockImage[] = [front, { ...front, view: "back" }, { ...front, view: "texture" }];
const shownImage = () => screen.getAllByRole("img")[0];

describe("ProductGallery", () => {
  it("shows the first image with three thumbnails, the first pressed", () => {
    render(<ProductGallery images={images} productName="Test Cream" />);
    const thumbs = screen.getAllByRole("button");
    expect(thumbs.map((thumb) => thumb.getAttribute("aria-label"))).toEqual([
      "Show image 1 of 3: front",
      "Show image 2 of 3: back of pack",
      "Show image 3 of 3: texture swatch",
    ]);
    expect(thumbs.map((thumb) => thumb.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
    expect(shownImage().getAttribute("aria-label")).toBe("Illustration of Test Cream, not a product photo");
    // thumbnails are named by their buttons, so their pictures stay out of the accessibility tree
    expect(screen.getAllByRole("img")).toHaveLength(1);
  });

  it("switches the shown image by click, and by Tab with Enter or Space", async () => {
    const user = userEvent.setup();
    render(<ProductGallery images={images} productName="Test Cream" />);
    const [first, second, third] = screen.getAllByRole("button");

    await user.click(third);
    expect(third.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(third);
    expect(shownImage().getAttribute("aria-label")).toBe("Illustration of Test Cream, texture swatch, not a product photo");

    first.focus();
    await user.tab();
    expect(document.activeElement).toBe(second);
    await user.keyboard("{Enter}");
    expect(second.getAttribute("aria-pressed")).toBe("true");
    expect(shownImage().getAttribute("aria-label")).toBe("Illustration of Test Cream, back of pack, not a product photo");

    await user.keyboard("{Shift>}{Tab}{/Shift}");
    await user.keyboard(" ");
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(shownImage().getAttribute("aria-label")).toBe("Illustration of Test Cream, not a product photo");
  });
});

describe("ProductImage views", () => {
  it("keeps the front view's label and caption, and names the other views", () => {
    const { rerender } = render(<ProductImage image={front} productName="Test Cream" />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Illustration of Test Cream, not a product photo");
    expect(screen.getByText("Illustrative product")).toBeTruthy();
    rerender(<ProductImage image={{ ...front, view: "back" }} productName="Test Cream" />);
    expect(screen.getByText("Illustrative product · back")).toBeTruthy();
    rerender(<ProductImage image={null} productName="Test Cream" />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("No image available for Test Cream");
  });
});
