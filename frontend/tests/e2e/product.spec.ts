import { expect, test, type Page } from "@playwright/test";
import { gotoHydrated } from "./helpers";

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const panel = (page: Page) => page.getByRole("tabpanel");
const focusBehindDialog = (page: Page) =>
  page.evaluate(() => {
    const active = document.activeElement;
    return active !== null && active !== document.body && active.closest("dialog") === null;
  });

test("Daily Dew lists its partial ingredients, and the drawer works by keyboard", async ({ page }) => {
  await gotoHydrated(page, "/products/daily-dew-moisturizer");
  await expect(heading(page)).toHaveText("Daily Dew Moisturizer");
  await page.getByRole("tab", { name: "Ingredients" }).click();
  await expect(panel(page)).toContainText("Partial example list.");
  const buttons = panel(page).getByRole("button");
  await expect(buttons).toHaveCount(3);
  expect(await buttons.evaluateAll((items) => items.map((item) => item.querySelector("b")?.textContent))).toEqual([
    "Water",
    "Glycerin",
    "Ceramide NP",
  ]);

  const glycerin = panel(page).getByRole("button", { name: /^Glycerin/ });
  await glycerin.focus();
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog", { name: "Glycerin" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Close" })).toBeFocused();
  await expect(drawer).toContainText("Example role: Humectant.");
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.press("Tab");
    expect(await focusBehindDialog(page)).toBe(false);
  }

  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(glycerin).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toBeHidden();
  await expect(glycerin).toBeFocused();
});

test("Everyday Mineral SPF says its ingredient information is unavailable", async ({ page }) => {
  await gotoHydrated(page, "/products/everyday-mineral-spf");
  await expect(panel(page)).toContainText("Unavailable");
  await page.getByRole("tab", { name: "Ingredients" }).click();
  await expect(panel(page)).toContainText("Ingredient information is unavailable for this example product.");
  await expect(panel(page).getByRole("button")).toHaveCount(0);
});

test("a product with missing details shows clear fallbacks", async ({ page }) => {
  await gotoHydrated(page, "/products/calm-barrier-balm");
  await expect(page.getByRole("img", { name: "No image available for Calm Barrier Balm" })).toBeVisible();
  await expect(page.getByText("Price not available")).toBeVisible();
  await expect(page.getByText("No example ratings")).toBeVisible();
});

test("an unknown product explains itself and offers a way back", async ({ page }) => {
  const response = await gotoHydrated(page, "/products/no-such-product");
  expect(response?.status()).toBe(404);
  await expect(heading(page)).toHaveText("We couldn’t find that product");
  await page.getByRole("main").getByRole("link", { name: "Search the Finder" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("search", { name: "Find example products" })).toBeVisible();
});

test("the Compare action opens the picker with this product chosen", { tag: "@phase5" }, async ({ page }) => {
  await gotoHydrated(page, "/products/daily-dew-moisturizer");
  const main = page.getByRole("main");
  await expect(main.getByRole("button", { name: "Add to routine" })).toBeVisible();
  await main.getByRole("link", { name: "Compare with another product" }).click();
  await expect(page).toHaveURL(/\/compare\?first=daily-dew$/);
  const choices = page.getByRole("list", { name: "Your choices" }).getByRole("listitem");
  await expect(choices).toHaveText([/^Daily Dew Moisturizer/, "2. Choose a product"]);
});

test("the sticky product bar sits under the header and never covers keyboard focus", async ({ page, isMobile }) => {
  test.skip(isMobile, "Keyboard focus runs on the desktop project.");
  await page.emulateMedia({ reducedMotion: "reduce" }); // focus scrolling then lands at once, so it can be measured
  await gotoHydrated(page, "/products/daily-dew-moisturizer");
  const row = page.getByRole("tablist", { name: "Product details" });
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  const bar = page.getByRole("navigation", { name: "Product sections" });
  await expect(bar).toBeVisible();

  const box = async (selector: string) =>
    page.evaluate((s) => {
      const r = document.querySelector(s)?.getBoundingClientRect();
      return r ? { top: r.top, bottom: r.bottom } : null;
    }, selector);
  const header = await box("header");
  const barTop = await bar.evaluate((el) => el.parentElement?.getBoundingClientRect().top ?? 0);
  expect(Math.abs(barTop - (header?.bottom ?? 0)), "bar starts at the header's bottom edge").toBeLessThanOrEqual(1);

  // Shift+Tab up from the footer: every focused control must land below the sticky bar.
  await page.getByRole("contentinfo").getByRole("link").first().focus();
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press("Shift+Tab");
    const focus = await page.evaluate(() => {
      const r = document.activeElement?.getBoundingClientRect();
      const bar = document.querySelector('nav[aria-label="Product sections"]')?.parentElement;
      const stickyBottom = bar?.getBoundingClientRect().bottom ?? 0;
      const inBar = !!bar && bar.contains(document.activeElement);
      return r ? { top: r.top, bottom: r.bottom, stickyBottom, inBar, what: document.activeElement?.outerHTML.slice(0, 120) } : null;
    });
    if (!focus || focus.inBar) continue;
    // A control must start below the bar; a container taller than the screen (a tab panel) must show part of itself below it.
    const tall = focus.bottom - focus.top > 300;
    const visibleEdge = tall ? focus.bottom : focus.top;
    expect(visibleEdge, `focused control ${i} (${focus.what}) is below the sticky bar`).toBeGreaterThanOrEqual(focus.stickyBottom - 1);
  }
  await expect(row).toBeAttached();
});
