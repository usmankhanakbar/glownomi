import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { gotoHydrated, openRoutineDialog, openSaveDialog } from "./helpers";

// One connected customer journey from empty browser data, with fictional values only.
const KEY = "glownomi:saved-data";
const FOOTER = "Made with GlowNomi · fictional example products";
const NOTE = "Private test note";
const main = (page: Page) => page.getByRole("main");
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const rawSaved = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);

// Records every text drawn on a canvas, so the exported image's contents can be checked exactly.
const recordDrawnText = (page: Page) =>
  page.addInitScript(() => {
    const drawn: string[] = [];
    Object.assign(window, { drawn });
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args: Parameters<typeof fillText>) {
      drawn.push(String(args[0]));
      return fillText.apply(this, args);
    };
  });

test.describe("connected journey", { tag: "@phase7" }, () => {
  test("Finder → product → compare → shelf → routine → check-in → PNG export, kept apart from the admin demo", async ({ page }) => {
    await recordDrawnText(page);

    // Finder to a product page.
    await gotoHydrated(page, "/");
    await page.getByRole("searchbox", { name: "What can we help you find?" }).fill("serum");
    await page.getByRole("button", { name: "Find" }).click();
    await expect(main(page).getByRole("status").first()).toHaveText("2 example products match.");
    await page.getByRole("tab", { name: "Relevant products" }).click();
    await page.getByRole("tabpanel").getByRole("link", { name: "Balance Serum" }).click();
    await expect(page).toHaveURL(/\/products\/balance-serum$/);

    // Compare it with another serum, then return to it from the comparison.
    await main(page).getByRole("link", { name: "Compare with another product" }).click();
    await page.getByRole("button", { name: "Add Evening Glow Serum", exact: true }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Compare products" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Balance Serum vs Evening Glow Serum");
    await expect(page.getByRole("region", { name: "Recent comparisons" }).getByRole("link")).toHaveText(["Balance Serum vs Evening Glow Serum"]);
    await main(page).getByRole("link", { name: "View Balance Serum", exact: true }).first().click();
    await expect(page).toHaveURL(/\/products\/balance-serum$/);

    // Save it to a shelf and add it to the routine for both periods.
    await (await openSaveDialog(page)).getByRole("checkbox", { name: "Owned" }).check();
    await expect(main(page).getByRole("status").filter({ hasText: "Saved to Owned." })).toBeVisible();
    await page.keyboard.press("Escape");
    const add = await openRoutineDialog(page);
    await add.getByLabel("Both").check();
    await add.getByRole("button", { name: "Add to routine" }).click();
    await expect(add.getByRole("status")).toContainText("Added Balance Serum to My routine (AM and PM).");
    await add.getByRole("link", { name: "View My Routine" }).click();
    await expect(tab(page, "My routine")).toHaveAttribute("aria-selected", "true");

    // A private note on the step must never reach the exported image.
    await page.getByRole("button", { name: "Edit Balance Serum (AM)" }).click();
    await page.getByRole("form", { name: "Edit Balance Serum (AM)" }).getByLabel("Notes").fill(NOTE);
    await page.getByRole("button", { name: "Save step" }).click();
    await expect(page.getByText("Saved Balance Serum (AM).")).toBeVisible();

    // Check in today.
    await tab(page, "Today").click();
    await page.getByRole("checkbox", { name: "Balance Serum (AM)" }).check();
    await expect(page.getByText("My routine: 1 of 2 scheduled steps done.")).toBeVisible();

    // Export the routine as a PNG and check exactly what was drawn.
    await tab(page, "My routine").click();
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await page.getByRole("button", { name: "Preview image" }).click();
    await page.getByLabel("Image title").fill("My serum routine");
    await page.evaluate(() => void ((window as unknown as { drawn: string[] }).drawn.length = 0));
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download image" }).click();
    const png = await readFile(await (await download).path());
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(1080);
    const drawn = await page.evaluate(() => [...new Set((window as unknown as { drawn: string[] }).drawn)]);
    expect(drawn).toEqual(["MY ROUTINE", "My serum routine", "Morning (AM)", "1. Balance Serum", "Evening (PM)", FOOTER]);
    expect(drawn.join(" ")).not.toContain(NOTE);

    // The saved data holds exactly what the journey created.
    const before = await rawSaved(page);
    const saved = JSON.parse(before as string).data;
    expect(Object.keys(saved).sort()).toEqual(["recentComparisons", "routine", "shelves"]);
    expect(saved.shelves.find((s: { id: string }) => s.id === "owned").items.map((i: { productId: string }) => i.productId)).toEqual(["balance-serum"]);
    expect(saved.routine.checkins).toEqual([expect.objectContaining({ routineId: "main", kind: "scheduled" })]);
    expect(saved.recentComparisons).toEqual([expect.objectContaining({ firstId: "balance-serum", secondId: "evening-glow" })]);

    // The admin demo neither sees nor changes customer data, and its own changes stay out of the customer's storage.
    await gotoHydrated(page, "/admin/catalog");
    await expect(main(page)).not.toContainText("Balance Serum");
    await gotoHydrated(page, "/admin/customers");
    await page.getByRole("button", { name: "Add customer" }).click();
    const form = page.getByRole("form", { name: "Add customer" });
    await form.getByLabel("Name").fill("Isolation Check");
    await form.getByLabel("Email").fill("isolation@example.com");
    await form.getByRole("button", { name: "Save customer" }).click();
    await expect(page.getByRole("region", { name: "Customers", exact: true }).getByRole("status")).toHaveText("Added customer “Isolation Check”.");
    expect(await rawSaved(page)).toBe(before);

    await gotoHydrated(page, "/profile");
    await expect(main(page).getByRole("listitem").filter({ hasText: "Owned" })).toContainText("1 product");
    await gotoHydrated(page, "/routine?tab=builder");
    await expect(page.getByRole("listitem", { name: "Balance Serum (AM)", exact: true })).toContainText(`Notes: ${NOTE}`);
    expect(await rawSaved(page)).toBe(before);
  });
});
