import { expect, test, type Page } from "@playwright/test";
import { gotoHydrated } from "./helpers";

const finder = (page: Page) => page.getByRole("search", { name: "Find example products" });
const queryBox = (page: Page) => finder(page).getByRole("searchbox", { name: "What can we help you find?" });
const status = (page: Page) => page.getByRole("main").getByRole("status");
const resultTab = (page: Page, name: string) => page.getByRole("tab", { name });
const storedText = (page: Page) =>
  page.evaluate(() => JSON.stringify({ session: { ...sessionStorage }, local: { ...localStorage } }));

async function search(page: Page, query: string) {
  await queryBox(page).fill(query);
  await finder(page).getByRole("button", { name: "Find" }).click();
}

test("text typed before the Finder finishes loading is kept", async ({ page }) => {
  // Hold every script for 1.5 s so typing happens before React takes over the page.
  await page.route("**/_next/static/chunks/**/*.js", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto("/");
  await queryBox(page).fill("serum");
  await page.waitForFunction(() => {
    const link = [...document.querySelectorAll("footer a")].at(-1);
    return link !== undefined && Object.keys(link).some((key) => key.startsWith("__reactFiber"));
  });
  await expect(queryBox(page)).toHaveValue("serum");
  await finder(page).getByRole("button", { name: "Find" }).click();
  await expect(status(page)).toHaveText("2 example products match.");
});

test("the blank state invites a search and lists the example catalog to explore", async ({ page }) => {
  await gotoHydrated(page, "/");
  await expect(page.getByRole("heading", { name: "Start with your question" })).toBeVisible();
  // As in the prototype, the products tab lists every example product before any search.
  await page.getByRole("tab", { name: "Relevant products" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("10 example products to explore");
  await expect(page.getByRole("tabpanel").getByRole("link", { name: /^View details for / })).toHaveCount(10);
  await expect(status(page)).toHaveText("");
});

test("query, filter and tab survive a product visit, browser Back and Forward, and a reload", async ({ page }) => {
  await gotoHydrated(page, "/");
  await search(page, "serum");
  await expect(status(page)).toHaveText("2 example products match.");
  await finder(page).getByRole("checkbox", { name: "Normal" }).check();
  await expect(status(page)).toHaveText("1 example product matches.");
  await resultTab(page, "Relevant products").click();
  await page.getByRole("tabpanel").getByRole("link", { name: "Evening Glow Serum" }).click();
  await expect(page).toHaveURL(/\/products\/evening-glow-serum$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Evening Glow Serum");

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(queryBox(page)).toHaveValue("serum");
  await expect(finder(page).getByRole("checkbox", { name: "Normal" })).toBeChecked();
  await expect(resultTab(page, "Relevant products")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel").getByRole("link", { name: "Evening Glow Serum" })).toBeVisible();

  await page.goForward();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Evening Glow Serum");
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Discovery" }).click();
  await expect(queryBox(page)).toHaveValue("serum");
  await expect(resultTab(page, "Relevant products")).toHaveAttribute("aria-selected", "true");

  await page.reload();
  await expect(queryBox(page)).toHaveValue("serum");
  await expect(status(page)).toHaveText("1 example product matches.");
  expect(new URL(page.url()).search).toBe("");
});

test("unsupported concerns and context details don't change results and are never stored", async ({ page }) => {
  await gotoHydrated(page, "/");
  await search(page, "mask");
  await expect(status(page)).toHaveText("2 example products match.");

  await finder(page).getByRole("checkbox", { name: "Redness" }).check();
  await expect(finder(page).getByText("Redness isn’t in the example catalog yet, so it doesn’t change the results.")).toBeVisible();
  await finder(page).getByLabel("Where on your body?").selectOption("Face");
  await finder(page).getByLabel("Gender").selectOption("Woman");
  await expect(finder(page).getByText("Body area and Gender: noted for this page only; not used for matching.")).toBeVisible();
  await expect(status(page)).toHaveText("2 example products match.");

  await resultTab(page, "Question analysis").click();
  await expect(page.getByRole("tabpanel")).toContainText("Redness (not in the example catalog); Body area; Gender");

  const stored = await storedText(page);
  for (const value of ["Face", "Woman", "Redness", "bodyArea", "gender"]) expect(stored).not.toContain(value);
});

test("no matches offers a clear action, and the Search button runs the search with the details", async ({ page }) => {
  await gotoHydrated(page, "/");
  await search(page, "vegan");
  await expect(status(page)).toHaveText("No example products match.");
  await page.getByRole("button", { name: "Clear filters & search" }).click();
  await expect(queryBox(page)).toHaveValue("");
  await expect(queryBox(page)).toBeFocused();
  await expect(page.getByRole("heading", { name: "Start with your question" })).toBeVisible();

  await queryBox(page).fill("cream");
  await finder(page).getByRole("checkbox", { name: "Dryness" }).check();
  await finder(page).getByRole("button", { name: "Search", exact: true }).click();
  await expect(status(page)).toHaveText(/example products? match/);
  await expect(page.getByRole("heading", { name: "Your Search Results" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Your Search Results" })).toBeInViewport();
});

test("a photo preview stays on the page, says it isn't analysed, and is never sent or stored", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") sent.push(`${request.method()} ${request.url()}`);
  });
  await gotoHydrated(page, "/");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
  );
  await finder(page).getByLabel("Add a photo").setInputFiles({ name: "skin.png", mimeType: "image/png", buffer: png });
  await expect(finder(page).getByRole("img", { name: "Preview of skin.png" })).toBeVisible();
  await expect(finder(page).getByText("Not analysed", { exact: true })).toBeVisible();
  const stored = await storedText(page);
  expect(stored).not.toContain("skin.png");
  expect(stored).not.toContain("blob:");

  await finder(page).getByRole("button", { name: "Remove photo" }).click();
  await expect(finder(page).getByRole("img", { name: "Preview of skin.png" })).toHaveCount(0);
  await finder(page)
    .getByLabel("Add a photo")
    .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") });
  await expect(finder(page).getByText("Choose a JPEG, PNG or WebP image.")).toBeVisible();
  expect(sent).toEqual([]);
});
