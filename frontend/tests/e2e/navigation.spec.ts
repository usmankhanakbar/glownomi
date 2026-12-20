import { expect, test, type Page } from "@playwright/test";
import { collectPageErrors, gotoHydrated, tabOntoLink, tabReachesLinks } from "./helpers";

const header = (page: Page) => page.getByRole("banner");
const menuButton = (page: Page, name: string) => header(page).getByRole("button", { name });
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const HOME_HEADING = /^Beauty feels better/;

test("keyboard: skip link, visible focus, Tools menu, Escape and navigation", async ({ page, isMobile, browserName }) => {
  test.skip(isMobile, "The keyboard flow runs on the desktop project.");
  await gotoHydrated(page, "/");
  const linksTabbable = await tabReachesLinks(page, browserName);
  await gotoHydrated(page, "/");

  const skipLink = page.getByRole("link", { name: "Skip to main content" });
  await tabOntoLink(page, skipLink, linksTabbable);
  await expect(skipLink).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#main")).toBeFocused();

  await gotoHydrated(page, "/");
  // Tab order: skip link, home link, Explore, Discover, Tools (Safari's default passes over the three links)
  for (let i = 0; i < (linksTabbable ? 5 : 2); i += 1) await page.keyboard.press("Tab");
  const tools = menuButton(page, "Tools");
  await expect(tools).toBeFocused();
  await expect(tools).toHaveCSS("outline-style", "solid");

  const myRoutine = header(page).getByRole("link", { name: "My Routine" });
  await page.keyboard.press("Enter");
  await expect(tools).toHaveAttribute("aria-expanded", "true");
  await tabOntoLink(page, myRoutine, linksTabbable);
  await page.keyboard.press("Escape");
  await expect(tools).toHaveAttribute("aria-expanded", "false");
  await expect(tools).toBeFocused();

  await page.keyboard.press("Enter");
  await tabOntoLink(page, myRoutine, linksTabbable);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/routine$/);
  await expect(heading(page)).toHaveText("My routines");
  await expect(tools).toHaveAttribute("aria-expanded", "false");
});

test("hover: a menu opens for mouse users and closes when the pointer leaves", async ({ page, isMobile }) => {
  test.skip(isMobile, "Hover applies to mouse users on the desktop project.");
  await gotoHydrated(page, "/");
  const explore = menuButton(page, "Explore");

  await explore.hover();
  await expect(explore).toHaveAttribute("aria-expanded", "true");
  await header(page).getByRole("link", { name: "Serums" }).hover();
  await expect(explore).toHaveAttribute("aria-expanded", "true");
  await page.mouse.move(5, 700);
  await expect(explore).toHaveAttribute("aria-expanded", "false");
});

test("touch: a tap opens the Tools menu, a tap outside closes it, a tapped link navigates", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The touch flow runs on the mobile project.");
  await gotoHydrated(page, "/");
  const tools = menuButton(page, "Tools");

  await tools.tap();
  await expect(tools).toHaveAttribute("aria-expanded", "true");
  // Tap empty page space below the open panel, which covers the hero on a phone.
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("no viewport");
  await page.touchscreen.tap(viewport.width / 2, viewport.height - 20);
  await expect(tools).toHaveAttribute("aria-expanded", "false");

  await tools.tap();
  await header(page).getByRole("link", { name: "Compare Products" }).tap();
  await expect(page).toHaveURL(/\/compare$/);
  await expect(heading(page)).toHaveText(/^Make room for/);
});

test("browser Back and Forward restore pages and close an open menu", async ({ page }) => {
  await gotoHydrated(page, "/");
  const tools = menuButton(page, "Tools");

  await tools.click();
  await header(page).getByRole("link", { name: "Shelves" }).click();
  await expect(page).toHaveURL(/\/shelves$/);
  await expect(heading(page)).toHaveText("Your shelves.");

  await tools.click();
  await expect(tools).toHaveAttribute("aria-expanded", "true");
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(heading(page)).toHaveText(HOME_HEADING);
  await expect(tools).toHaveAttribute("aria-expanded", "false");

  await page.goForward();
  await expect(page).toHaveURL(/\/shelves$/);
  await expect(heading(page)).toHaveText("Your shelves.");
  await expect(tools).toHaveAttribute("aria-expanded", "false");
});

test("unknown pages show the custom 404 with a way home", async ({ page }) => {
  const response = await gotoHydrated(page, "/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(heading(page)).toHaveText("Page not found");

  await page.getByRole("main").getByRole("link", { name: "Go to the homepage" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(heading(page)).toHaveText(HOME_HEADING);
});

test("content pages load without console errors", async ({ page }) => {
  const pageErrors = collectPageErrors(page);

  for (const path of [
    "/",
    "/compare",
    "/shelves",
    "/routine",
    "/profile",
    "/account",
    "/tools",
    "/about",
    "/contact",
    "/products/daily-dew-moisturizer",
  ]) {
    await page.goto(path);
    await expect(heading(page)).toBeVisible();
  }
  expect(pageErrors()).toEqual([]);
});

test("the approved logo loads in the header and footer in the normal build", async ({ page }) => {
  await gotoHydrated(page, "/");
  for (const region of [header(page), page.getByRole("contentinfo")]) {
    const logo = region.getByRole("img", { name: "GlowNomi" });
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute("src", "/brand/glownomi-logo.png");
    // naturalWidth is 0 until the file has really loaded and decoded.
    await expect.poll(() => logo.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0))).toBe(1640);
  }
});
