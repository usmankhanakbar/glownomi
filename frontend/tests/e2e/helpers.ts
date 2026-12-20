import { expect, test, type Locator, type Page } from "@playwright/test";

// Safari's Tab skips links unless "Press Tab to highlight each item" is on (Option-Tab always reaches them). Playwright's
// WebKit on Windows keeps that default and can't send Option-Tab, while Linux WebKit tabs to links. So a test presses Tab
// once on a fresh page to find out; only WebKit may skip links, and the caller reloads the page afterwards.
export async function tabReachesLinks(page: Page, browserName: string) {
  await page.keyboard.press("Tab");
  const reached = await page.evaluate(() => document.activeElement?.tagName === "A");
  if (!reached) expect(browserName, "only WebKit may skip links with Tab").toBe("webkit");
  return reached;
}

// A keyboard step onto a link: Tab where Tab reaches links, otherwise focus the link directly, as Option-Tab would.
export async function tabOntoLink(page: Page, link: Locator, linksTabbable: boolean) {
  if (linksTabbable) await page.keyboard.press("Tab");
  else await link.focus();
  await expect(link).toBeFocused();
}

// WebKit rejects Next.js's own link-prefetch fetches with this message when a navigation cancels them.
const CANCELLED_FETCH = /^Fetch API cannot load (\S+) due to access control checks\.$/;

// Collects console errors (and hydration warnings when asked) and uncaught page errors. Exactly one case is set aside:
// that WebKit message for a same-origin "?_rsc=" prefetch, raised while a full-page navigation is pending (after the
// main frame requested the next document, before it commits). Traced in Phase 7: the outgoing page's prefetches are
// refused before they are sent, so no request event exists for them. The count set aside goes into the test's
// annotations; anything else, including that message at any other moment, is a problem.
export function collectPageErrors(page: Page, { hydrationWarnings = false } = {}) {
  const problems: string[] = [];
  const note = { type: "cancelled prefetches set aside", description: "0" };
  test.info().annotations.push(note);
  let leavingPage = false;
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) leavingPage = true;
  });
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) leavingPage = false;
  });
  page.on("console", (message) => {
    if (message.type() === "error" || (hydrationWarnings && /hydrat/i.test(message.text()))) {
      problems.push(`${page.url()} console ${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => {
    const url = CANCELLED_FETCH.exec(error.stack?.split("\n")[0] ?? "")?.[1];
    if (url && leavingPage && isOwnPrefetch(url, page.url())) note.description = String(Number(note.description) + 1);
    else problems.push(`${page.url()} page error: ${error.stack?.split("\n")[0] ?? error.message}`);
  });
  return () => [...problems];
}

function isOwnPrefetch(raw: string, pageUrl: string) {
  const url = new URL(raw);
  return url.origin === new URL(pageUrl).origin && url.searchParams.has("_rsc");
}

// Saved data is read from browser storage just after hydration, and storage is checked once per page load at that read
// (every reader shows "Loading your …" until then). Tests that break storage on purpose wait for it first, or a slow
// engine can run that check after the break and correctly report "Saving is off" instead of a failed write.
export async function waitForSavedData(page: Page) {
  await expect(page.getByText(/^Loading your /)).toHaveCount(0);
}

// Buttons and client-side links only respond once React has hydrated the page. Under load that can lag behind the
// visible HTML, so interacting tests wait for it. React tags each hydrated DOM node with "__reactFiber" keys, and
// the footer's last link is hydrated last.
export async function gotoHydrated(page: Page, path: string) {
  const response = await page.goto(path);
  await page.waitForFunction(() => {
    const lastLink = [...document.querySelectorAll("footer a")].at(-1);
    return lastLink !== undefined && Object.keys(lastLink).some((key) => key.startsWith("__reactFiber"));
  });
  return response;
}

/** Opens the product page Save dialog and returns its shelf group. */
export async function openSaveDialog(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  return page.getByRole("dialog", { name: "Save this product" }).getByRole("group", { name: "Save to shelves" });
}

/** Opens the product page routine dialog and returns its form group. */
export async function openRoutineDialog(page: Page) {
  await page.getByRole("button", { name: "+ Add to routine" }).click();
  return page.getByRole("group", { name: "Add to a routine" });
}
