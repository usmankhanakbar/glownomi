import { expect, test, type Page } from "@playwright/test";
import { gotoHydrated } from "./helpers";

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// 200% zoom in a 1280×800 window lays pages out exactly like a 640×400 viewport at twice the pixel density.
test.describe("200% zoom", () => {
  test.use({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 });

  test("the Finder, its results and the ingredient drawer stay usable", async ({ page, isMobile }) => {
    test.skip(isMobile, "Zoom is checked on the desktop project.");
    await gotoHydrated(page, "/");
    await page.getByRole("searchbox", { name: "What can we help you find?" }).fill("serum");
    await page.getByRole("button", { name: "Find" }).click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText("2 example products match.");
    await page.getByRole("tab", { name: "Relevant products" }).click();
    await expect(page.getByRole("tabpanel").getByRole("link", { name: "Balance Serum" })).toBeVisible();
    expect(await overflow(page), "Finder overflow in px").toBeLessThanOrEqual(0);

    await gotoHydrated(page, "/products/daily-dew-moisturizer");
    expect(await overflow(page), "product page overflow in px").toBeLessThanOrEqual(0);
    await page.getByRole("tab", { name: "Ingredients" }).click();
    await page.getByRole("tabpanel").getByRole("button", { name: /^Water/ }).click();
    const close = page.getByRole("dialog", { name: "Water" }).getByRole("button", { name: "Close" });
    await expect(close).toBeInViewport();
    await close.click();
  });
});

// The baseline viewports from docs/05-DESIGN-SYSTEM.md.
const viewports = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

for (const viewport of viewports) {
  test(`header, menus and footer fit at ${viewport.width}×${viewport.height}`, async ({ page, isMobile }) => {
    test.skip(isMobile, "The viewport sweep runs once, on the desktop project.");
    await page.setViewportSize(viewport);
    await gotoHydrated(page, "/");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "horizontal overflow in px").toBeLessThanOrEqual(0);

    const header = page.getByRole("banner");
    for (const name of ["Sign in", "My account"]) {
      await expect(header.getByRole("link", { name })).toBeInViewport();
    }

    for (const name of ["Explore", "Tools"]) {
      const trigger = header.getByRole("button", { name });
      await trigger.click();
      const list = page.locator(`[id="${await trigger.getAttribute("aria-controls")}"]`);
      await expect(list).toBeVisible();
      const box = await list.boundingBox();
      if (!box) throw new Error(`${name} menu has no layout box`);
      expect(box.x, `${name} menu left edge`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${name} menu right edge`).toBeLessThanOrEqual(viewport.width);
      await page.keyboard.press("Escape");
      await expect(list).toBeHidden();
      await expect(trigger, `${name} gets focus back after Escape`).toBeFocused();
    }

    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Beauty Finder" })).toBeVisible();
  });
}
