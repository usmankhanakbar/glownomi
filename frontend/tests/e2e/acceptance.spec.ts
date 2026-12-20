import { resolve } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { products } from "../../src/data/fixtures/catalog";
import { collectPageErrors, gotoHydrated, tabOntoLink, tabReachesLinks } from "./helpers";

// Cross-cutting acceptance checks from docs/07 ("Quality"), with empty or fictional seeded browser data.
const KEY = "glownomi:saved-data";
const AXE = resolve("node_modules/axe-core/axe.min.js"); // installed with eslint-plugin-jsx-a11y; no new dependency
const ROUTES = [
  "/",
  ...products.map((p) => `/products/${p.slug}`),
  "/compare",
  "/compare/daily-dew/balance-serum",
  "/compare/daily-dew/not-a-product",
  "/shelves",
  "/shelves/owned",
  "/routine",
  "/routine?tab=builder",
  "/routine?tab=progress",
  "/routine?tab=reminders",
  "/profile",
  "/account",
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/premium",
  "/premium/checkout",
  "/tools",
  "/tools/ingredients",
  "/tools/alternatives",
  "/tools/flags",
  "/about",
  "/contact",
  "/admin",
  ...["catalog", "customers", "content", "memberships", "team", "integrations", "settings", "activity"].map((s) => `/admin/${s}`),
];
const KEY_ROUTES = ["/", "/products/featherlight-oil-balancing-gel-moisturizer", "/compare?first=daily-dew&second=featherlight-gel", "/compare/featherlight-gel/calm-barrier", "/shelves/owned", "/routine?tab=builder", "/profile", "/account", "/sign-up", "/premium", "/premium/checkout", "/tools/flags", "/contact", "/admin/customers"];
const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

type Violation = { id: string; impact: string | null; nodes: number; target: string };

async function axeViolations(page: Page): Promise<Violation[]> {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    type AxeResult = { violations: { id: string; impact: string | null; nodes: { target: string[] }[] }[] };
    const axe = (window as unknown as { axe: { run: (context: Document, options: object) => Promise<AxeResult> } }).axe;
    const result = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
    return result.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, target: v.nodes[0]?.target.join(" ") ?? "" }));
  });
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

type ShelfItemSeed = { productId: string; status: string; addedAt: string };
const shelvesWith = (owned: ShelfItemSeed[]) =>
  (["owned", "wishlist", "liked", "disliked"] as const).map((id) => ({
    id,
    name: id[0].toUpperCase() + id.slice(1),
    description: "",
    kind: "default",
    items: id === "owned" ? owned : [],
  }));

// Seeds saved data once, before the first page load; later loads keep whatever the app saved since.
async function seedSavedData(page: Page, raw: string) {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem("e2e-seeded")) {
        localStorage.setItem(key, value);
        sessionStorage.setItem("e2e-seeded", "1");
      }
    },
    [KEY, raw] as const,
  );
}

test.describe("acceptance", { tag: "@phase7" }, () => {
  test("every route has one h1 and the page landmarks, and logs no errors, hydration warnings or off-site requests", async ({ page }) => {
    test.setTimeout(240_000);
    const problems: string[] = [];
    const pageErrors = collectPageErrors(page, { hydrationWarnings: true });
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (url.host !== "localhost:3100" && url.protocol !== "data:" && url.protocol !== "blob:") problems.push(`${page.url()} off-site request: ${r.url()}`);
    });
    for (const path of ROUTES) {
      const response = await gotoHydrated(page, path);
      expect(response?.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
      for (const role of ["banner", "main", "contentinfo"] as const) await expect(page.getByRole(role), `${path} ${role}`).toHaveCount(1);
    }
    expect([...problems, ...pageErrors()]).toEqual([]);
  });

  test("the page-error check still reports genuine errors, and the WebKit cancellation text outside a page change", async ({ page }) => {
    const pageErrors = collectPageErrors(page);
    await gotoHydrated(page, "/about");
    await page.evaluate(() => {
      console.error("genuine console error");
      setTimeout(() => {
        throw new Error("genuine page error");
      });
      setTimeout(() => {
        throw new TypeError(`Fetch API cannot load ${location.origin}/?_rsc=selfcheck due to access control checks.`);
      });
    });
    await expect.poll(() => pageErrors().length).toBe(3);
    expect(pageErrors().join("\n")).toContain("genuine console error");
    expect(pageErrors().join("\n")).toContain("genuine page error");
  });

  test("key pages fit every baseline viewport without sideways scrolling", async ({ page, isMobile }) => {
    test.skip(isMobile, "The viewport sweep runs once, on the desktop project.");
    test.setTimeout(300_000);
    const failures: string[] = [];
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      for (const path of KEY_ROUTES) {
        await gotoHydrated(page, path);
        const extra = await overflow(page);
        if (extra > 0) failures.push(`${viewport.width}×${viewport.height} ${path}: ${extra}px`);
      }
    }
    expect(failures).toEqual([]);
  });

  test("axe finds no serious or critical accessibility violations, including open drawers and form errors", async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const serious: string[] = [];
    const minor: string[] = [];
    const check = async (label: string) => {
      for (const v of await axeViolations(page)) (v.impact === "serious" || v.impact === "critical" ? serious : minor).push(`${label}: ${v.id} (${v.impact}, ${v.nodes}) ${v.target}`);
    };
    for (const path of ROUTES) {
      await gotoHydrated(page, path);
      await check(path);
    }
    await gotoHydrated(page, "/products/daily-dew-moisturizer");
    await page.getByRole("tab", { name: "Ingredients" }).click();
    await page.getByRole("tabpanel").getByRole("button", { name: /^Water/ }).click();
    await check("ingredient drawer open");
    await gotoHydrated(page, "/sign-up");
    await page.getByRole("button", { name: "Create demo account" }).click();
    await check("sign-up with errors");
    await gotoHydrated(page, "/admin/customers");
    await page.getByRole("button", { name: "Add customer" }).click();
    await page.getByRole("button", { name: "Save customer" }).click();
    await check("admin form with errors");
    testInfo.annotations.push({ type: "axe moderate or minor", description: minor.join("\n") || "none" });
    expect(serious).toEqual([]);
  });

  test("with reduced motion requested, nothing animates or transitions", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const moving = () =>
      page.evaluate(
        () =>
          document.getAnimations().length +
          [...document.querySelectorAll("*")].filter((el) => {
            const s = getComputedStyle(el);
            return s.animationName !== "none" || s.transitionDuration.split(",").some((d) => parseFloat(d) > 0);
          }).length,
      );
    await gotoHydrated(page, "/");
    await page.getByRole("banner").getByRole("button", { name: "Tools" }).click();
    expect(await moving()).toBe(0);
    await gotoHydrated(page, "/products/daily-dew-moisturizer");
    await page.getByRole("tab", { name: "Ingredients" }).click();
    await page.getByRole("tabpanel").getByRole("button", { name: /^Water/ }).click();
    await expect(page.getByRole("dialog", { name: "Water" })).toBeVisible();
    expect(await moving()).toBe(0);
  });

  test("the skip link comes first, moves focus to the main content, and focus stays visible", async ({ page, isMobile, browserName }) => {
    test.skip(isMobile, "Keyboard focus is checked on the desktop project.");
    await gotoHydrated(page, "/");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    const linksTabbable = await tabReachesLinks(page, browserName);
    if (!linksTabbable) {
      // Safari's default: Tab passes over links to the first button (see tabReachesLinks)
      await expect(page.getByRole("banner").getByRole("button", { name: "Explore" })).toBeFocused();
    }
    test.info().annotations.push({ type: "Tab reaches links", description: String(linksTabbable) });
    await gotoHydrated(page, "/");
    await tabOntoLink(page, skip, linksTabbable);
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await page.keyboard.press("Tab");
    const outline = await page.evaluate(() => {
      // A search field draws its ring on its form (:focus-within), so the form's outline counts for it.
      const active = document.activeElement as Element;
      const own = getComputedStyle(active);
      const s = own.outlineStyle === "none" && active.closest("form") ? getComputedStyle(active.closest("form") as Element) : own;
      return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
    });
    expect(outline.style).not.toBe("none");
    expect(outline.width).toBeGreaterThan(0);
  });

  test("a mouse click draws no focus ring, keyboard focus draws one, and Escape returns focus to the menu button", async ({ page, isMobile }) => {
    test.skip(isMobile, "Keyboard and mouse focus are checked on the desktop project.");
    const ring = (target: Locator) =>
      target.evaluate((el) => ({ focusVisible: el.matches(":focus-visible"), outline: getComputedStyle(el).outlineStyle }));
    await gotoHydrated(page, "/");
    const tools = page.getByRole("banner").getByRole("button", { name: "Tools" });
    await tools.click();
    await expect(tools).toBeFocused();
    expect(await ring(tools)).toEqual({ focusVisible: false, outline: "none" });
    await page.keyboard.press("Escape");
    await expect(tools).toHaveAttribute("aria-expanded", "false");
    await expect(tools).toBeFocused();

    await gotoHydrated(page, "/products/daily-dew-moisturizer");
    const thumbs = page.getByRole("list", { name: "Daily Dew Moisturizer images" }).getByRole("button");
    await thumbs.first().click();
    expect(await ring(thumbs.first())).toEqual({ focusVisible: false, outline: "none" });
    await page.keyboard.press("Tab");
    await expect(thumbs.nth(1)).toBeFocused();
    expect(await ring(thumbs.nth(1))).toEqual({ focusVisible: true, outline: "solid" });
  });

  test("existing data from every phase shows everywhere and is not rewritten by reading it", async ({ page }) => {
    const shelves = shelvesWith([{ productId: "daily-dew", status: "in-use", addedAt: "2026-11-18T10:00:00.000Z" }]);
    const step = { id: "dew-am", productId: "daily-dew", period: "AM", order: 0, frequency: "daily", days: [], customLabel: "", notes: "", paused: false, createdOn: "2026-11-01" };
    const routine = {
      selectedId: "main",
      routines: [{ id: "main", name: "Existing routine", description: "", isMain: true, createdAt: "2026-01-01T00:00:00.000Z", steps: [step] }],
      checkins: [],
      reminders: { enabled: false, morning: "08:00", evening: "21:00" },
    };
    const data = {
      shelves,
      routine,
      recentComparisons: [{ firstId: "daily-dew", secondId: "balance-serum", viewedAt: "2026-11-18T10:00:00.000Z" }],
      beautyProfile: { skinType: "dry", concerns: ["dryness"], avoid: ["kaolin"], interests: [] },
    };
    const raw = JSON.stringify({ version: 1, data });
    await seedSavedData(page, raw);
    await gotoHydrated(page, "/profile");
    await expect(page.getByRole("region", { name: "Beauty preferences" })).toContainText("Dryness");
    await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: "Owned" })).toContainText("1 product");
    await gotoHydrated(page, "/routine");
    await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Existing routine");
    await expect(page.getByRole("checkbox", { name: "Daily Dew Moisturizer (AM)" })).toBeVisible();
    await gotoHydrated(page, "/compare");
    await expect(page.getByRole("region", { name: "Recent comparisons" }).getByRole("link")).toHaveText(["Daily Dew Moisturizer vs Balance Serum"]);
    await page.reload();
    await gotoHydrated(page, "/shelves/owned");
    await expect(page.getByRole("main")).toContainText("Daily Dew Moisturizer");
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe(raw);
  });

  test("every product detail tab shows its content, and arrow keys move between tabs", async ({ page }) => {
    await gotoHydrated(page, "/products/daily-dew-moisturizer");
    const panel = page.getByRole("tabpanel");
    const tabs: [string, string][] = [
      ["Overview", "Partial example"],
      ["Ingredients", "Ceramide NP"],
      ["Benefits", "not results or claims"],
      ["Concerns", "isn’t a suitability or safety assessment"],
      ["Reviews", "Reviews aren’t connected in this prototype"],
    ];
    for (const [name, text] of tabs) {
      await page.getByRole("tab", { name }).click();
      await expect(page.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
      await expect(panel).toContainText(text);
    }
    await page.getByRole("tab", { name: "Reviews" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Overview" })).toBeFocused();
    await expect(panel).toContainText("Partial example");
  });

  test("a shelf sorts by recently added and by name, both ways", async ({ page }) => {
    const owned = [
      { productId: "balance-serum", status: "in-use", addedAt: "2026-11-10T10:00:00.000Z" },
      { productId: "cloud-comfort", status: "unopened", addedAt: "2026-11-12T10:00:00.000Z" },
      { productId: "daily-dew", status: "empty", addedAt: "2026-11-11T10:00:00.000Z" },
    ];
    await seedSavedData(page, JSON.stringify({ version: 1, data: { shelves: shelvesWith(owned) } }));
    await gotoHydrated(page, "/shelves/owned");
    await page.getByRole("button", { name: "Select", exact: true }).click();
    const order = () =>
      page
        .getByRole("main")
        .getByRole("checkbox", { name: /^Select (?!all)/ })
        .evaluateAll((boxes) => boxes.map((box) => box.getAttribute("aria-label")?.replace("Select ", "")));
    await expect.poll(order).toEqual(["Cloud Comfort Cleanser", "Daily Dew Moisturizer", "Balance Serum"]);
    await page.getByLabel("Sort products").selectOption("name-asc");
    await expect.poll(order).toEqual(["Balance Serum", "Cloud Comfort Cleanser", "Daily Dew Moisturizer"]);
    await page.getByLabel("Sort products").selectOption("name-desc");
    await expect.poll(order).toEqual(["Daily Dew Moisturizer", "Cloud Comfort Cleanser", "Balance Serum"]);
  });

  test("the product gallery changes image by keyboard or touch, fits 360px, and single or missing images get no thumbnails", async ({
    page,
    isMobile,
  }) => {
    await gotoHydrated(page, "/products/daily-dew-moisturizer");
    const thumbs = page.getByRole("list", { name: "Daily Dew Moisturizer images" }).getByRole("button");
    const shown = page.getByRole("main").getByRole("img", { name: /^Illustration of Daily Dew Moisturizer/ });
    const named = (view: string) => `Illustration of Daily Dew Moisturizer${view}, not a product photo`;
    await expect(thumbs).toHaveCount(3);
    await expect(thumbs.first()).toHaveAttribute("aria-pressed", "true");
    await expect(shown).toHaveAccessibleName(named(""));

    if (isMobile) {
      await thumbs.nth(1).tap();
      await expect(shown).toHaveAccessibleName(named(", back of pack"));
      await thumbs.nth(2).tap();
    } else {
      await thumbs.first().focus();
      await page.keyboard.press("Tab");
      await expect(thumbs.nth(1)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(shown).toHaveAccessibleName(named(", back of pack"));
      await page.keyboard.press("Tab");
      await page.keyboard.press(" ");
    }
    await expect(thumbs.nth(2)).toHaveAttribute("aria-pressed", "true");
    await expect(thumbs.first()).toHaveAttribute("aria-pressed", "false");
    await expect(shown).toHaveAccessibleName(named(", texture swatch"));

    if (!isMobile) {
      await page.setViewportSize({ width: 360, height: 800 });
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      for (const thumb of await thumbs.all()) {
        const box = await thumb.boundingBox();
        expect(box && box.x >= 0 && box.x + box.width <= 360 && box.height >= 44, JSON.stringify(box)).toBe(true);
      }
    }

    for (const slug of ["cloud-comfort-cleanser", "calm-barrier-balm"]) {
      await gotoHydrated(page, `/products/${slug}`);
      await expect(page.getByRole("main").getByRole("button", { name: /^Show image/ })).toHaveCount(0);
    }
    await expect(page.getByRole("img", { name: "No image available for Calm Barrier Balm" })).toBeVisible();
  });

  test("form labels never overlap their fields at the narrowest and widest baseline widths", async ({ page, isMobile }) => {
    test.skip(isMobile, "Checked once, on the desktop project.");
    test.setTimeout(120_000);
    const failures: string[] = [];
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/", "/shelves/owned", "/routine?tab=builder", "/account", "/sign-up", "/contact", "/tools/flags"]) {
        await gotoHydrated(page, path);
        const overlapping = await page.evaluate(() =>
          [...document.querySelectorAll("label[for]")].flatMap((label) => {
            const field = document.getElementById(label.getAttribute("for") ?? "");
            const a = label.getBoundingClientRect();
            const b = field?.getBoundingClientRect();
            if (!b || !a.width || !b.width) return []; // not rendered
            const overlap = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
            return overlap ? [label.textContent?.trim() ?? ""] : [];
          }),
        );
        failures.push(...overlapping.map((name) => `${width}px ${path}: "${name}"`));
      }
    }
    expect(failures).toEqual([]);
  });
});
