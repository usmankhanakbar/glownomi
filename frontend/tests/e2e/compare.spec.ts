import { expect, test, type Locator, type Page } from "@playwright/test";
import { gotoHydrated } from "./helpers";

const KEY = "glownomi:saved-data";
const DEW = "Daily Dew Moisturizer";
const SERUM = "Balance Serum";
const GEL = "Featherlight Oil-Balancing Gel Moisturizer";
const SPF = "Everyday Mineral SPF";
const LIMIT = "Two products selected. Remove or replace one to choose another.";
const EMPTY_SECOND = "2. Choose a product";

const picker = (page: Page) => page.getByRole("region", { name: "Choose two products" });
const choices = (page: Page) => page.getByRole("list", { name: "Your choices" }).getByRole("listitem");
const chose = (...names: string[]) => names.map((name) => new RegExp(`^${name}`));
const compareLink = (page: Page) => page.getByRole("dialog").getByRole("link", { name: "Compare products" });
const openPicker = (page: Page) => page.getByRole("button", { name: "Choose products to compare" }).click();
const add = (page: Page, name: string) => picker(page).getByRole("button", { name: `Add ${name}`, exact: true });
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const panel = (page: Page) => page.getByRole("tabpanel");
const recent = (page: Page) => page.getByRole("region", { name: "Recent comparisons" });
const examples = (page: Page) => page.getByRole("region", { name: "Popular comparisons" });
const saved = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null")?.data ?? null, KEY);

// The visible note and the ingredient names of one ingredient panel.
const readIngredients = async (scope: Locator) => ({
  note: await scope.locator("p", { hasText: /Partial example list|Ingredient information is unavailable/ }).first().innerText(),
  names: await scope.getByRole("button").evaluateAll((buttons) => buttons.map((b) => b.querySelector("b")?.textContent)),
});

test.describe("comparison", { tag: "@phase5" }, () => {
  test("the picker takes two different products, explains why a third can't be added, and can remove or replace", async ({ page }) => {
    await gotoHydrated(page, "/compare");
    await openPicker(page);
    await expect(choices(page)).toHaveText(["1. Choose a product", EMPTY_SECOND]);
    await expect(page.getByRole("dialog").getByText("Choose two products", { exact: true })).toBeVisible();

    const search = picker(page).getByRole("searchbox", { name: "Search the example catalog" });
    await search.fill("zzz");
    await expect(picker(page).getByText("No example products match “zzz”.")).toBeVisible();
    await search.fill("moisturizer");
    await expect(picker(page).getByRole("list", { name: "Example products" }).getByRole("listitem")).toHaveCount(3);
    await add(page, DEW).click();
    await expect(picker(page).getByRole("status")).toHaveText(`Added ${DEW}. Choose one more product.`);
    await expect(page.getByRole("dialog").getByText("Choose one more product", { exact: true })).toBeVisible();
    await search.fill("");
    await add(page, SERUM).click();
    await expect(choices(page)).toHaveText(chose(DEW, SERUM));
    await expect(page).toHaveURL(/\/compare\?first=daily-dew&second=balance-serum$/);
    await expect(compareLink(page)).toBeVisible();

    // The refused choice stays focusable, so activating it can explain the limit.
    const third = add(page, SPF);
    await expect(third).toHaveAttribute("aria-disabled", "true");
    await third.focus();
    await page.keyboard.press("Enter");
    await expect(picker(page).getByRole("status")).toHaveText(LIMIT);
    await expect(choices(page)).toHaveText(chose(DEW, SERUM));

    await picker(page).getByRole("button", { name: `Replace ${DEW}` }).click();
    await expect(search).toBeFocused();
    await expect(picker(page).getByRole("status")).toHaveText(`Choose a product to replace ${DEW}.`);
    await add(page, GEL).click();
    await expect(picker(page).getByRole("status")).toHaveText(`Replaced ${DEW} with ${GEL}.`);
    await expect(choices(page)).toHaveText(chose(GEL, SERUM));

    await picker(page).getByRole("button", { name: `Remove ${GEL}` }).click();
    await expect(choices(page)).toHaveText([...chose(SERUM), EMPTY_SECOND]);
    await expect(page).toHaveURL(/\/compare\?first=balance-serum$/);
    await expect(search).toBeFocused();
  });

  test("the picker keeps only valid, different products from its link", async ({ page }) => {
    await gotoHydrated(page, "/compare?first=daily-dew&second=daily-dew");
    await expect(choices(page)).toHaveText([...chose(DEW), EMPTY_SECOND]);
    await gotoHydrated(page, "/compare?first=not-a-product&second=balance-serum");
    await expect(choices(page)).toHaveText([...chose(SERUM), EMPTY_SECOND]);
  });

  test("a comparison opens on At a glance and keeps its pair through tabs, reload, Back and Forward", async ({ page }) => {
    await gotoHydrated(page, "/compare?first=daily-dew&second=balance-serum");
    await compareLink(page).click();
    await expect(page).toHaveURL(/\/compare\/daily-dew\/balance-serum$/);
    await expect(heading(page)).toHaveText(`${DEW} vs ${SERUM}`);
    await expect(page.getByRole("tablist", { name: "Comparison details" }).getByRole("tab")).toHaveText([
      "At a glance",
      "Ingredients",
      "Benefits",
      "Concerns",
      "Reviews",
      "Retailer preview",
      "Alternatives",
      "Similar comparisons",
    ]);
    await expect(tab(page, "At a glance")).toHaveAttribute("aria-selected", "true");
    await expect(panel(page).getByRole("row", { name: /^Example price/ })).toHaveText(/\$24\.00.*\$28\.00/);

    const tabs: [string, string][] = [
      ["Ingredients", "Both partial lists include Water, Glycerin."],
      ["Benefits", "Lightweight cream texture"],
      ["Concerns", "Acne & breakouts"],
      ["Reviews", "Reviews aren’t connected in this prototype"],
      ["Retailer preview", "No retailers are connected"],
      ["Alternatives", `Compare ${GEL} with ${DEW}`],
      ["Similar comparisons", `${SERUM} vs Evening Glow Serum`],
    ];
    for (const [name, text] of tabs) {
      await tab(page, name).click();
      await expect(panel(page)).toContainText(text);
      await expect(heading(page)).toHaveText(`${DEW} vs ${SERUM}`);
    }

    await page.reload();
    await expect(heading(page)).toHaveText(`${DEW} vs ${SERUM}`);
    await expect(tab(page, "At a glance")).toHaveAttribute("aria-selected", "true");
    await page.goBack();
    await expect(page).toHaveURL(/\/compare\?first=daily-dew&second=balance-serum$/);
    await expect(choices(page)).toHaveText(chose(DEW, SERUM));
    await page.goForward();
    await expect(page).toHaveURL(/\/compare\/daily-dew\/balance-serum$/);
    await expect(heading(page)).toHaveText(`${DEW} vs ${SERUM}`);
  });

  test("Back from a comparison returns to the picker with both choices", async ({ page }) => {
    await gotoHydrated(page, "/compare");
    await openPicker(page);
    await add(page, DEW).click();
    await add(page, SERUM).click();
    await compareLink(page).click();
    await expect(heading(page)).toHaveText(`${DEW} vs ${SERUM}`);
    await page.goBack();
    await expect(page).toHaveURL(/\/compare\?first=daily-dew&second=balance-serum$/);
    await expect(choices(page)).toHaveText(chose(DEW, SERUM));
    await page.goForward();
    await expect(heading(page)).toHaveText(`${DEW} vs ${SERUM}`);
  });

  test("recent comparisons record valid views only, treat A/B and B/A as one, and keep other saved data", async ({ page }) => {
    const routine = {
      selectedId: "main",
      routines: [{ id: "main", name: "My routine", description: "", isMain: true, createdAt: "2026-01-01T00:00:00.000Z", steps: [] }],
      checkins: [],
      reminders: { enabled: false, morning: "08:00", evening: "21:00" },
    };
    await page.addInitScript(
      ([key, value]) => {
        if (sessionStorage.getItem("e2e-seeded")) return;
        localStorage.setItem(key, value);
        sessionStorage.setItem("e2e-seeded", "1");
      },
      [KEY, JSON.stringify({ version: 1, data: { routine } })] as const,
    );
    await gotoHydrated(page, "/compare");
    await expect(recent(page)).toContainText("Comparisons you open appear here.");
    await expect(examples(page).getByRole("link")).toHaveCount(5);

    await gotoHydrated(page, "/compare/daily-dew/balance-serum");
    await expect(recent(page).getByRole("link")).toHaveText([`${DEW} vs ${SERUM}`]);
    await expect(recent(page).getByRole("link").first()).toHaveAttribute("aria-current", "page");
    await gotoHydrated(page, "/compare/daily-dew/daily-dew");
    await gotoHydrated(page, "/compare/daily-dew/not-a-product");
    await expect(recent(page).getByRole("link")).toHaveText([`${DEW} vs ${SERUM}`]);

    await examples(page).getByRole("link", { name: `${DEW} vs ${GEL}` }).click();
    await expect(heading(page)).toHaveText(`${DEW} vs ${GEL}`);
    await expect(recent(page).getByRole("link")).toHaveText([`${DEW} vs ${GEL}`, `${DEW} vs ${SERUM}`]);

    await gotoHydrated(page, "/compare/balance-serum/daily-dew");
    await expect(recent(page).getByRole("link")).toHaveText([`${SERUM} vs ${DEW}`, `${DEW} vs ${GEL}`]);
    await page.goBack();
    await expect(heading(page)).toHaveText(`${DEW} vs ${GEL}`);
    await page.goForward();
    await expect(heading(page)).toHaveText(`${SERUM} vs ${DEW}`);

    await gotoHydrated(page, "/compare");
    await expect(recent(page).getByRole("link")).toHaveText([`${SERUM} vs ${DEW}`, `${DEW} vs ${GEL}`]);
    const data = await saved(page);
    expect(data.recentComparisons).toMatchObject([
      { firstId: "balance-serum", secondId: "daily-dew" },
      { firstId: "daily-dew", secondId: "featherlight-gel" },
    ]);
    expect(data.routine).toEqual(routine);
  });

  test("a link with the same product twice or an unknown id offers a way back to the picker", async ({ page }) => {
    await gotoHydrated(page, "/compare/daily-dew/daily-dew");
    await expect(heading(page)).toHaveText("These products can’t be compared");
    await expect(page).toHaveTitle(/Comparison not available/);
    await expect(page.getByText(`Both choices are ${DEW}. Choose a different product to compare it with.`)).toBeVisible();
    await page.getByRole("link", { name: `Choose a product to compare with ${DEW}` }).click();
    await expect(page).toHaveURL(/\/compare\?first=daily-dew$/);
    await expect(choices(page)).toHaveText([...chose(DEW), EMPTY_SECOND]);

    await gotoHydrated(page, "/compare/not-a-product/balance-serum");
    await expect(page.getByText("We couldn’t find an example product with the ID “not-a-product”.")).toBeVisible();
    await page.getByRole("link", { name: `Choose a product to compare with ${SERUM}` }).click();
    await expect(page).toHaveURL(/\/compare\?first=balance-serum$/);

    await gotoHydrated(page, "/compare/nope/also-nope");
    await expect(page.getByText("We couldn’t find example products with the ID “nope” or “also-nope”.")).toBeVisible();
    await page.getByRole("link", { name: "Choose two products to compare" }).click();
    await expect(page).toHaveURL(/\/compare$/);
    expect(await saved(page)).toBeNull();
  });

  test("comparison ingredients match the product pages for a partial and an unavailable list", async ({ page }) => {
    await gotoHydrated(page, "/products/daily-dew-moisturizer");
    await tab(page, "Ingredients").click();
    const dew = await readIngredients(panel(page));
    await gotoHydrated(page, "/products/everyday-mineral-spf");
    await tab(page, "Ingredients").click();
    const spf = await readIngredients(panel(page));
    expect(dew.names).toEqual(["Water", "Glycerin", "Ceramide NP"]);
    expect(dew.note).toContain("Partial example list.");
    expect(spf).toEqual({ note: "Ingredient information is unavailable for this example product.", names: [] });

    await gotoHydrated(page, "/compare/daily-dew/everyday-mineral-spf");
    await expect(panel(page).getByRole("row", { name: /^Ingredient list/ })).toHaveText(/Partial example, 3 listed.*Unavailable/);
    await tab(page, "Ingredients").click();
    expect(await readIngredients(panel(page).getByRole("region", { name: DEW }))).toEqual(dew);
    expect(await readIngredients(panel(page).getByRole("region", { name: SPF }))).toEqual(spf);
    await expect(panel(page)).toContainText("At least one ingredient list is unavailable, so the lists can’t be compared.");
    await panel(page).getByRole("region", { name: DEW }).getByRole("button", { name: /^Water/ }).click();
    const drawer = page.getByRole("dialog", { name: "Water" });
    await expect(drawer).toContainText(`Listed in the partial example ingredient list for ${DEW}.`);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });

  test("a comparison still opens when this browser can't save it as recent", async ({ page }) => {
    await page.addInitScript((key) => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name: string, value: string) {
        if (name === key) throw new DOMException("Storage is full", "QuotaExceededError");
        return setItem.call(this, name, value);
      };
    }, KEY);
    await gotoHydrated(page, "/compare/daily-dew/balance-serum");
    await expect(heading(page)).toHaveText(`${DEW} vs ${SERUM}`);
    await expect(recent(page).getByRole("alert")).toHaveText("This browser couldn’t save this comparison to your recent list.");
    await expect(recent(page)).toContainText("Comparisons you open appear here.");
    await tab(page, "Ingredients").click();
    await expect(panel(page)).toContainText("Both partial lists include Water, Glycerin.");
  });

  test("the picker and a long-named comparison fit a 360px screen", async ({ page, isMobile }) => {
    test.skip(isMobile, "Checked once, on the desktop project, at the narrowest baseline width.");
    await page.setViewportSize({ width: 360, height: 800 });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await gotoHydrated(page, "/compare?first=featherlight-gel&second=daily-dew");
    expect(await overflow(), "picker overflow in px").toBeLessThanOrEqual(0);
    await gotoHydrated(page, "/compare/featherlight-gel/calm-barrier");
    for (const name of ["At a glance", "Ingredients", "Alternatives"]) {
      await tab(page, name).click();
      expect(await overflow(), `${name} overflow in px`).toBeLessThanOrEqual(0);
    }
  });
});
