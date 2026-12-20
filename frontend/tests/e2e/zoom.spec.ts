import fs from "node:fs";
import { openSaveDialog } from "./helpers";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
// The plain library launcher: the test runner's own one adds this project's viewport and device settings.
import { chromium } from "playwright";

// Real browser zoom, not viewport emulation: a fresh Chromium profile whose default page zoom is set to 200%,
// in a 1280×800 window with no viewport override. The test first proves the zoom took effect.
test("pages stay usable at real 200% browser zoom", async ({ isMobile }, testInfo) => {
  test.skip(isMobile, "Real zoom is checked once, in desktop Chromium.");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "glownomi-zoom-"));
  fs.mkdirSync(path.join(profile, "Default"));
  const zoomLevel = Math.log(2) / Math.log(1.2); // Chromium zoom levels are powers of 1.2
  fs.writeFileSync(
    path.join(profile, "Default", "Preferences"),
    JSON.stringify({ partition: { default_zoom_level: { x: zoomLevel } } }),
  );
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    viewport: null,
    // Clear the device settings the test runner injects; a real window has none.
    deviceScaleFactor: undefined,
    isMobile: undefined,
    hasTouch: undefined,
    args: ["--window-size=1280,800"],
  });
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    const base = String(testInfo.project.use.baseURL);
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

    await page.goto(`${base}/`);
    const metrics = await page.evaluate(() => ({ width: window.innerWidth, ratio: window.devicePixelRatio }));
    testInfo.annotations.push({ type: "zoom", description: JSON.stringify(metrics) });
    expect(metrics.ratio, "browser zoom took effect").toBe(2);

    await page.getByRole("searchbox", { name: "What can we help you find?" }).fill("serum");
    await page.getByRole("button", { name: "Find" }).click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText("2 example products match.");
    expect(await overflow(), "Finder overflow in px").toBeLessThanOrEqual(0);

    await page.goto(`${base}/products/daily-dew-moisturizer`);
    await (await openSaveDialog(page)).getByRole("checkbox", { name: "Owned" }).check();
    expect(await overflow(), "product page overflow in px").toBeLessThanOrEqual(0);
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Ingredients" }).click();
    await page.getByRole("tabpanel").getByRole("button", { name: /^Water/ }).click();
    await expect(page.getByRole("dialog", { name: "Water" }).getByRole("button", { name: "Close" })).toBeInViewport();
    await page.keyboard.press("Escape");

    await page.goto(`${base}/shelves/owned`);
    // Select mode shows the checkboxes; the first click can land before hydration, so it is retried.
    await expect(async () => {
      const select = page.getByRole("button", { name: "Select", exact: true });
      if (await select.isVisible()) await select.click();
      await expect(page.getByRole("checkbox", { name: "Select Daily Dew Moisturizer" })).toBeVisible({ timeout: 1000 });
    }).toPass();
    expect(await overflow(), "shelf page overflow in px").toBeLessThanOrEqual(0);
  } finally {
    await context.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
});
