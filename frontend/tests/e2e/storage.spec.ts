import { expect, test, type Page } from "@playwright/test";
import { gotoHydrated } from "./helpers";

const KEY = "glownomi:saved-data";
const storedValue = (page: Page) => page.evaluate((key) => window.localStorage.getItem(key), KEY);

// Init scripts run again on every navigation, so a session flag seeds the value only once per test.
async function seedSavedData(page: Page, raw: string) {
  await page.addInitScript(
    ([key, value]) => {
      if (window.sessionStorage.getItem("e2e-seeded")) return;
      window.localStorage.setItem(key, value);
      window.sessionStorage.setItem("e2e-seeded", "1");
    },
    [KEY, raw] as const,
  );
}

test.describe("saved data states", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, "Storage states run on the desktop project.");
  });

  test("shows no notice when nothing is saved", async ({ page }) => {
    await gotoHydrated(page, "/");
    await expect(page.getByText("Saving is off in this browser")).toHaveCount(0);
    await expect(page.getByText("Saved data couldn't be read")).toHaveCount(0);
  });

  test("warns that saving is off when the browser blocks storage, and the site still works", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("Storage is blocked for this test", "SecurityError");
        },
      });
    });
    await gotoHydrated(page, "/");
    await expect(page.getByText("Saving is off in this browser")).toBeVisible();

    await page.getByRole("banner").getByRole("button", { name: "Tools" }).click();
    await page.getByRole("banner").getByRole("link", { name: "Shelves" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your shelves.");
  });

  test("leaves unreadable data untouched until the user confirms a reset", async ({ page }) => {
    await seedSavedData(page, "{not json");
    await gotoHydrated(page, "/");
    await expect(page.getByText("Saved data couldn't be read")).toBeVisible();
    expect(await storedValue(page)).toBe("{not json");

    const reset = page.getByRole("button", { name: "Reset saved data" });
    await reset.click();
    const dialog = page.getByRole("dialog", { name: "Reset saved data?" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();

    // The page behind the modal is inert, so Tab never reaches it.
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press("Tab");
      const focusBehindDialog = await page.evaluate(() => {
        const active = document.activeElement;
        return active !== null && active !== document.body && active.closest("dialog") === null;
      });
      expect(focusBehindDialog).toBe(false);
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(reset).toBeFocused();
    expect(await storedValue(page)).toBe("{not json");

    await reset.click();
    await dialog.getByRole("button", { name: "Reset data" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Saved data was reset")).toBeVisible();
    await expect(page.getByRole("button", { name: "Dismiss" })).toBeFocused();
    expect(await storedValue(page)).toBeNull();
    await expect(page.getByText("Saved data couldn't be read")).toHaveCount(0);
  });

  test("never overwrites data saved by a newer version", async ({ page }) => {
    const newer = JSON.stringify({ version: 99, data: { fromTheFuture: true } });
    await seedSavedData(page, newer);
    await page.goto("/");
    await expect(page.getByText("Saved data is from a newer version of GlowNomi")).toBeVisible();

    await page.reload();
    await expect(page.getByText("Saved data is from a newer version of GlowNomi")).toBeVisible();
    expect(await storedValue(page)).toBe(newer);
  });

  test("notices when another tab breaks the saved data", async ({ context, page }) => {
    await gotoHydrated(page, "/");

    const otherTab = await context.newPage();
    await otherTab.goto("/");
    await otherTab.evaluate((key) => window.localStorage.setItem(key, "{broken"), KEY);

    await expect(page.getByText("Saved data couldn't be read")).toBeVisible();
    await otherTab.close();
  });
});
