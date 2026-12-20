import { expect, test, type Page } from "@playwright/test";
import { gotoHydrated, openSaveDialog, waitForSavedData } from "./helpers";

const KEY = "glownomi:saved-data";
type Entry = { productId: string; status: "unopened" | "in-use" | "empty" };

// Disposable test data: each test seeds its own shelves once, in its own fresh browser context.
async function seed(page: Page, contents: Partial<Record<"owned" | "wishlist", Entry[]>>) {
  const shelves = (["owned", "wishlist", "liked", "disliked"] as const).map((id) => ({
    id,
    name: id[0].toUpperCase() + id.slice(1),
    description: "",
    kind: "default",
    items: (id === "owned" || id === "wishlist" ? (contents[id] ?? []) : []).map((item, i) => ({
      ...item,
      addedAt: `2026-11-18T10:0${i}:00.000Z`,
    })),
  }));
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem("e2e-seeded")) return;
      localStorage.setItem(key, value);
      sessionStorage.setItem("e2e-seeded", "1");
    },
    [KEY, JSON.stringify({ version: 1, data: { shelves } })] as const,
  );
}

const main = (page: Page) => page.getByRole("main");
const row = (page: Page, name: string) => main(page).getByRole("listitem").filter({ hasText: name });
const select = (page: Page, name: string) => page.getByRole("checkbox", { name: `Select ${name}` });
const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);

// Products are chosen in the prototype's Select mode, which shows a checkbox on each product.
async function choose(page: Page, name: string) {
  const toggle = page.getByRole("button", { name: "Select", exact: true });
  if (await toggle.isVisible()) await toggle.click();
  await select(page, name).check();
}

const moveDialog = (page: Page) => page.getByRole("dialog", { name: /^Move / });

async function openMove(page: Page) {
  await page.getByRole("button", { name: "Move to…", exact: true }).click();
  return moveDialog(page);
}

async function moveSelected(page: Page, to: string) {
  await (await openMove(page)).getByRole("button", { name: new RegExp(`^${to}`) }).click();
}

test("product → Save → profile card → shelf → select and move → reload", async ({ page }) => {
  await gotoHydrated(page, "/products/daily-dew-moisturizer");
  await (await openSaveDialog(page)).getByRole("checkbox", { name: "Owned" }).check();
  await expect(main(page).getByRole("status").filter({ hasText: "Saved to Owned." })).toBeVisible();

  await gotoHydrated(page, "/profile");
  const card = row(page, "Owned");
  await expect(card).toContainText("1 product");
  await card.getByRole("link", { name: "Owned" }).click();
  await expect(page).toHaveURL(/\/shelves\/owned$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Owned");

  await choose(page, "Daily Dew Moisturizer");
  await moveSelected(page, "Wishlist");
  await expect(page.getByText("Moved 1 product to Wishlist.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nothing here yet" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Nothing here yet" })).toBeVisible();
  await gotoHydrated(page, "/shelves/wishlist");
  await expect(row(page, "Daily Dew Moisturizer")).toBeVisible();
});

test.describe("shelf management", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, "Detailed shelf scenarios run on the desktop project.");
  });

  test("duplicate adds and moves are explained, and the destination keeps its entry", async ({ page }) => {
    await seed(page, {
      owned: [{ productId: "daily-dew", status: "in-use" }, { productId: "balance-serum", status: "unopened" }],
      wishlist: [{ productId: "daily-dew", status: "empty" }],
    });
    await gotoHydrated(page, "/shelves/owned");
    await page.getByRole("button", { name: "+ Add products" }).click();
    const add = page.getByRole("dialog", { name: "Add products" });
    await expect(add.getByRole("button", { name: "Daily Dew Moisturizer is on this shelf" })).toBeDisabled();
    await add.getByRole("button", { name: "Close" }).click();
    await expect(main(page).getByRole("listitem")).toHaveCount(2);

    await choose(page, "Daily Dew Moisturizer");
    const dialog = await openMove(page);
    await expect(dialog.getByRole("button", { name: /^Wishlist/ })).toContainText("1 already here");
    await expect(dialog).toContainText(
      "Where a product is already on the shelf you choose, moving removes it from Owned and that shelf keeps its own entry and status.",
    );
    await dialog.getByRole("button", { name: /^Wishlist/ }).click();
    await expect(row(page, "Daily Dew Moisturizer")).toHaveCount(0);

    await gotoHydrated(page, "/shelves/wishlist");
    await expect(main(page).getByRole("listitem")).toHaveCount(1);
    await expect(row(page, "Daily Dew Moisturizer").getByLabel("Status")).toHaveValue("empty");
  });

  test("Select all shown covers only visible items, and changing the view clears the selection", async ({ page }) => {
    await seed(page, {
      owned: [
        { productId: "daily-dew", status: "in-use" },
        { productId: "balance-serum", status: "in-use" },
        { productId: "soft-reset", status: "empty" },
      ],
    });
    await gotoHydrated(page, "/shelves/owned");
    await page.getByRole("button", { name: "In use", exact: true }).click();
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await page.getByRole("button", { name: "Select all", exact: true }).click();
    await expect(page.getByText("2 of 3 products shown · 2 selected")).toBeVisible();

    await page.getByRole("button", { name: "All", exact: true }).click();
    await expect(page.getByText("3 of 3 products shown · 0 selected")).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /^Select /, checked: true })).toHaveCount(0);

    await select(page, "Soft Reset Cleanser").check();
    await page.getByLabel("Search shelf").fill("balance");
    await expect(page.getByText("1 of 3 products shown · 0 selected")).toBeVisible();
  });

  test("removal asks first: cancel keeps the product, confirm removes it for good", async ({ page }) => {
    await seed(page, {
      owned: [{ productId: "daily-dew", status: "in-use" }, { productId: "balance-serum", status: "unopened" }],
    });
    await gotoHydrated(page, "/shelves/owned");
    await choose(page, "Balance Serum");
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Remove 1 product from Owned?" });
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(row(page, "Balance Serum")).toBeVisible();

    await page.getByRole("main").getByRole("button", { name: "Remove", exact: true }).first().click();
    await dialog.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByText("Removed 1 product from Owned.")).toBeVisible();
    await page.reload();
    await expect(row(page, "Balance Serum")).toHaveCount(0);
    await expect(row(page, "Daily Dew Moisturizer")).toBeVisible();
  });

  test("moving the last item to a new shelf leaves a clear empty state", async ({ page }) => {
    await seed(page, { owned: [{ productId: "quiet-clay", status: "unopened" }] });
    await gotoHydrated(page, "/shelves/owned");
    await choose(page, "Quiet Clay Mask");
    const dialog = await openMove(page);
    await dialog.getByLabel("New shelf name").fill("Travel");
    await dialog.getByRole("button", { name: "Move to a new shelf" }).click();
    await expect(page.getByText("Moved 1 product to Travel.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Nothing here yet" })).toBeVisible();

    await gotoHydrated(page, "/shelves");
    await expect(row(page, "Travel")).toContainText("1 saved");
    await row(page, "Travel").getByRole("link", { name: "Travel" }).click();
    await expect(row(page, "Quiet Clay Mask")).toBeVisible();
  });

  test("a failed save shows an error and leaves both shelves unchanged", async ({ page }) => {
    await seed(page, {
      owned: [{ productId: "daily-dew", status: "in-use" }],
      wishlist: [{ productId: "balance-serum", status: "unopened" }],
    });
    await gotoHydrated(page, "/shelves/owned");
    await waitForSavedData(page);
    const before = await stored(page);
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("Storage is full", "QuotaExceededError");
      };
    });
    await choose(page, "Daily Dew Moisturizer");
    await moveSelected(page, "Wishlist");
    await expect(page.getByText("This browser couldn’t save the change, so your shelves are unchanged.")).toBeVisible();
    await expect(row(page, "Daily Dew Moisturizer")).toBeVisible();
    expect(await stored(page)).toBe(before);
  });

  test("unavailable products, searches with no match, and custom shelves are handled", async ({ page }) => {
    await seed(page, {
      owned: [{ productId: "retired-product", status: "unopened" }, { productId: "daily-dew", status: "in-use" }],
    });
    await gotoHydrated(page, "/shelves/owned");
    await expect(row(page, "Unavailable product")).toContainText("It’s no longer in the example catalog.");
    await page.getByLabel("Search shelf").fill("zzz");
    await expect(page.getByText("Try another filter or search.")).toBeVisible();
    await page.getByRole("button", { name: "Clear search and status" }).click();
    await expect(page.getByText("2 of 2 products shown · 0 selected")).toBeVisible();

    await gotoHydrated(page, "/shelves");
    await page.getByRole("button", { name: "+ New shelf" }).click();
    await page.getByLabel("Shelf name").fill("Owned");
    await page.getByRole("button", { name: "Create shelf" }).click();
    await expect(page.getByText("You already have a shelf with that name.")).toBeVisible();
    await page.getByLabel("Shelf name").fill("Travel kit");
    await page.getByRole("button", { name: "Create shelf" }).click();
    await page.getByRole("link", { name: "Open Travel kit" }).click();
    await page.getByRole("button", { name: "Edit shelf" }).click();
    await page.getByLabel("Shelf name").fill("Trips");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Trips");
  });
});
