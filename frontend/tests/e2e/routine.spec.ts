import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { gotoHydrated, openRoutineDialog, waitForSavedData } from "./helpers";

const KEY = "glownomi:saved-data";
const SAVE_FAILED = "This browser couldn’t save the change, so your routine is unchanged.";
type Period = "AM" | "PM";

// Disposable test data: each test seeds its own saved data once, in its own fresh browser context.
const stepSeed = (id: string, productId: string, period: Period, order: number, extra: object = {}) => ({
  id, productId, period, order, frequency: "daily", days: [], customLabel: "", notes: "", paused: false,
  createdOn: "2026-01-01", ...extra,
});
const routineSeed = (id: string, name: string, createdAt: string, steps: object[] = [], isMain = false) => ({
  id, name, description: "", isMain, createdAt, steps,
});
const routineData = (routines: object[], checkins: object[] = [], selectedId = "main") => ({
  selectedId, routines, checkins, reminders: { enabled: false, morning: "08:00", evening: "21:00" },
});
const mainWith = (steps: object[]) => routineData([routineSeed("main", "My routine", "2026-01-01T00:00:00.000Z", steps, true)]);

async function seed(page: Page, routine: object, otherSlices: object = {}) {
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem("e2e-seeded")) return;
      localStorage.setItem(key, value);
      sessionStorage.setItem("e2e-seeded", "1");
    },
    [KEY, JSON.stringify({ version: 1, data: { ...otherSlices, routine } })] as const,
  );
}

const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);
const savedRoutine = async (page: Page) => JSON.parse((await stored(page)) ?? "null")?.data.routine;
const stepItem = (page: Page, label: string) => page.getByRole("listitem", { name: label, exact: true });
// The routine being shown is the last breadcrumb item.
const chosenRoutine = (page: Page) => page.getByRole("navigation", { name: "Breadcrumb" }).locator('[aria-current="page"]');
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
// Builder dialogs: Settings (rename, make main, delete), Add a product and Share.
async function openSettings(page: Page) {
  await tab(page, "My routine").click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  return page.getByRole("dialog", { name: "Routine settings" });
}
async function openAdd(page: Page) {
  await page.getByRole("button", { name: "+ Add product" }).first().click();
  return page.getByRole("dialog", { name: "Add a product" });
}
const closeDialog = (page: Page, name: string) =>
  page.getByRole("dialog", { name }).getByRole("button", { name: "Close", exact: true }).first().click();
async function openShare(page: Page) {
  await page.getByRole("button", { name: "Share", exact: true }).click();
}
async function switchTo(page: Page, name: string) {
  await page.getByRole("button", { name: "Switch routine" }).click();
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
}
const failWrites = async (page: Page) => {
  await waitForSavedData(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Storage is full", "QuotaExceededError");
    };
  });
};

test("create → add from product details → edit → check in → progress → reload → delete", async ({ page }) => {
  await gotoHydrated(page, "/routine");
  await page.getByRole("button", { name: "+ New routine" }).click();
  await page.getByLabel("Routine name").fill("Evening reset");
  await page.getByRole("button", { name: "Create routine" }).click();
  await expect(page.getByText("Created Evening reset.")).toBeVisible();
  await expect(chosenRoutine(page)).toHaveText("Evening reset");

  await gotoHydrated(page, "/products/daily-dew-moisturizer");
  const box = await openRoutineDialog(page);
  await expect(box.getByLabel("Routine").locator("option:checked")).toHaveText("Evening reset");
  await box.getByLabel("Both").check();
  await box.getByRole("button", { name: "Add to routine" }).click();
  await expect(box.getByRole("status")).toContainText("Added Daily Dew Moisturizer to Evening reset (AM and PM).");
  await box.getByRole("link", { name: "View My Routine" }).click();

  await expect(page).toHaveURL(/\/routine\?tab=builder&routine=routine-[^&]+&step=step-/);
  await expect(tab(page, "My routine")).toHaveAttribute("aria-selected", "true");
  await expect(stepItem(page, "Daily Dew Moisturizer (AM)")).toContainText("From the product page");
  await expect(stepItem(page, "Daily Dew Moisturizer (AM)")).toBeFocused();

  await page.getByRole("button", { name: "Edit Daily Dew Moisturizer (PM)" }).click();
  const editor = page.getByRole("form", { name: "Edit Daily Dew Moisturizer (PM)" });
  await expect(editor.getByLabel("Apply these changes to both AM and PM")).not.toBeChecked();
  await editor.getByLabel("How often").selectOption("alternate-days");
  await editor.getByLabel("Notes").fill("Pea-sized amount");
  await editor.getByRole("button", { name: "Save step" }).click();
  await expect(page.getByText("Saved Daily Dew Moisturizer (PM).")).toBeVisible();
  await expect(stepItem(page, "Daily Dew Moisturizer (PM)")).toContainText("Every other day");
  await expect(stepItem(page, "Daily Dew Moisturizer (PM)")).toContainText("Notes: Pea-sized amount");
  await expect(stepItem(page, "Daily Dew Moisturizer (AM)")).toContainText("Every day");
  await expect(stepItem(page, "Daily Dew Moisturizer (AM)")).not.toContainText("Pea-sized");

  await tab(page, "Today").click();
  await page.getByRole("checkbox", { name: "Daily Dew Moisturizer (AM)" }).check();
  await expect(page.getByText("Evening reset: 1 of 2 scheduled steps done.")).toBeVisible();
  await tab(page, "Progress").click();
  await expect(page.getByText("Evening reset: 1 scheduled and 0 flexible check-ins.")).toBeVisible();
  const todayItem = page.getByRole("list", { name: "Check-ins by day" }).getByRole("listitem").filter({ hasText: "(today)" });
  await expect(todayItem).toContainText("1 scheduled, 0 flexible");

  await gotoHydrated(page, page.url());
  await tab(page, "Progress").click();
  await expect(page.getByText("Evening reset: 1 scheduled and 0 flexible check-ins.")).toBeVisible();
  await tab(page, "Today").click();
  await expect(page.getByRole("checkbox", { name: "Daily Dew Moisturizer (AM)" })).toBeChecked();

  await (await openSettings(page)).getByRole("button", { name: "Delete routine" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete Evening reset?" });
  await expect(dialog).toContainText("This removes the routine, its steps and its check-in history.");
  await dialog.getByRole("button", { name: "Delete routine" }).click();
  await expect(page.getByText("Deleted Evening reset.")).toBeVisible();
  await expect(chosenRoutine(page)).toHaveText("My routine");
  const saved = await savedRoutine(page);
  expect(saved.routines.map((r: { name: string }) => r.name)).toEqual(["My routine"]);
  expect(saved.checkins).toEqual([]);
});

test("duplicate and partial additions keep the existing step and link to it", async ({ page }) => {
  const existing = stepSeed("dew-am", "daily-dew", "AM", 0, { frequency: "specific-days", days: [1], notes: "Keep me", paused: true });
  await seed(page, mainWith([existing]));
  await gotoHydrated(page, "/products/daily-dew-moisturizer");
  const box = await openRoutineDialog(page);
  const status = box.getByRole("status");

  await box.getByLabel("Morning (AM)").check();
  await box.getByRole("button", { name: "Add to routine" }).click();
  await expect(status).toContainText("Daily Dew Moisturizer is already in My routine for AM.");

  await box.getByLabel("Both").check();
  await box.getByRole("button", { name: "Add to routine" }).click();
  await expect(status).toContainText(
    "Added the PM step only. Daily Dew Moisturizer was already in My routine for AM, and that step keeps its settings.",
  );
  const steps = (await savedRoutine(page)).routines[0].steps;
  expect(steps).toHaveLength(2);
  expect(steps[0]).toEqual(existing);
  expect(steps[1]).toMatchObject({ productId: "daily-dew", period: "PM", frequency: "daily", notes: "", paused: false });

  await box.getByLabel("Morning (AM)").check();
  await box.getByRole("button", { name: "Add to routine" }).click();
  await box.getByRole("link", { name: "View My Routine" }).click();
  await expect(page).toHaveURL(/step=dew-am/);
  await expect(stepItem(page, "Daily Dew Moisturizer (AM)")).toContainText("From the product page");

  // A plain link to /routine from there starts fresh on Today.
  await page.getByRole("contentinfo").getByRole("link", { name: "My Routine" }).click();
  await expect(page).toHaveURL(/\/routine$/);
  await expect(tab(page, "Today")).toHaveAttribute("aria-selected", "true");
});

test("AM and PM steps are edited separately unless 'apply to both' is chosen", async ({ page }) => {
  await seed(
    page,
    // The Daily Dew steps were added together with "Both", so they share a pair id.
    mainWith([
      stepSeed("dew-am", "daily-dew", "AM", 0, { pairId: "dew-am" }),
      stepSeed("dew-pm", "daily-dew", "PM", 0, { pairId: "dew-am" }),
      stepSeed("serum-am", "balance-serum", "AM", 1),
    ]),
  );
  await gotoHydrated(page, "/routine?tab=builder");

  await page.getByRole("button", { name: "Edit Daily Dew Moisturizer (AM)" }).click();
  await page.getByLabel("Notes").fill("AM note");
  await page.getByRole("button", { name: "Save step" }).click();
  await expect(stepItem(page, "Daily Dew Moisturizer (AM)")).toContainText("Notes: AM note");
  await expect(stepItem(page, "Daily Dew Moisturizer (PM)")).not.toContainText("Notes:");

  await page.getByRole("button", { name: "Edit Daily Dew Moisturizer (PM)" }).click();
  const editor = page.getByRole("form", { name: "Edit Daily Dew Moisturizer (PM)" });
  await editor.getByLabel("How often").selectOption("specific-days");
  await editor.getByLabel("Mon").check();
  await editor.getByLabel("Apply these changes to both AM and PM").check();
  await editor.getByRole("button", { name: "Save step" }).click();
  await expect(page.getByText("Saved Daily Dew Moisturizer (PM) and its AM step.")).toBeVisible();
  await expect(stepItem(page, "Daily Dew Moisturizer (AM)")).toContainText("On Mon");
  await expect(stepItem(page, "Daily Dew Moisturizer (PM)")).toContainText("On Mon");
  // Only the changed schedule was copied: the AM note stays, and the PM step gains none.
  await expect(stepItem(page, "Daily Dew Moisturizer (AM)")).toContainText("Notes: AM note");
  await expect(stepItem(page, "Daily Dew Moisturizer (PM)")).not.toContainText("Notes:");

  await page.getByRole("button", { name: "Edit Balance Serum (AM)" }).click();
  await expect(page.getByRole("form", { name: "Edit Balance Serum (AM)" })).toBeVisible();
  await expect(page.getByLabel("Apply these changes to both AM and PM")).toHaveCount(0);
});

test("steps can be paused and reordered, and both survive a reload", async ({ page }) => {
  await seed(page, mainWith([stepSeed("dew-am", "daily-dew", "AM", 0), stepSeed("serum-am", "balance-serum", "AM", 1)]));
  await gotoHydrated(page, "/routine?tab=builder");
  const amSteps = page.getByRole("region", { name: "Morning (AM) steps" }).getByRole("listitem");
  await expect(amSteps).toHaveText([/Daily Dew Moisturizer/, /Balance Serum/]);

  await page.getByRole("button", { name: "Move up Balance Serum (AM)" }).click();
  await expect(amSteps).toHaveText([/Balance Serum/, /Daily Dew Moisturizer/]);
  await expect(page.getByRole("button", { name: "Move down Balance Serum (AM)" })).toBeFocused();

  await page.getByRole("button", { name: "Pause Daily Dew Moisturizer (AM)" }).click();
  await expect(stepItem(page, "Daily Dew Moisturizer (AM)")).toContainText("Paused");
  await tab(page, "Today").click();
  await expect(page.getByRole("checkbox", { name: "Balance Serum (AM)" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Daily Dew Moisturizer (AM)" })).toHaveCount(0);
  await expect(page.getByText("0 not scheduled today · 1 paused")).toBeVisible();

  await gotoHydrated(page, "/routine?tab=builder");
  await expect(amSteps).toHaveText([/Balance Serum/, /Daily Dew Moisturizer.*Paused/]);
  await page.getByRole("button", { name: "Resume Daily Dew Moisturizer (AM)" }).click();
  await expect(stepItem(page, "Daily Dew Moisturizer (AM)")).not.toContainText("Paused");
});

test("the last routine is protected", async ({ page }) => {
  await gotoHydrated(page, "/routine");
  await openSettings(page);
  await expect(page.getByRole("button", { name: "Delete routine" })).toBeDisabled();
  await expect(page.getByText("You need at least one routine, so your last routine can’t be deleted.")).toBeVisible();
});

test("deleting can be cancelled, and deleting the main routine promotes the earliest-created one left", async ({ page }) => {
  const checkins = ["main", "night"].map((routineId) => ({ routineId, stepId: "x", localDate: "2026-11-17", kind: "scheduled" }));
  await seed(
    page,
    routineData(
      [
        routineSeed("main", "Everyday", "2026-01-01T00:00:00.000Z", [], true),
        routineSeed("night", "Night", "2026-11-10T00:00:00.000Z"),
        routineSeed("travel", "Travel", "2026-11-05T00:00:00.000Z"),
      ],
      checkins,
    ),
  );
  await gotoHydrated(page, "/routine");
  const before = await stored(page);

  await (await openSettings(page)).getByRole("button", { name: "Delete routine" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete Everyday?" });
  await expect(dialog).toContainText("check-in history");
  await expect(dialog).toContainText("Travel will become your main routine.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(await stored(page)).toBe(before);
  await expect(chosenRoutine(page)).toHaveText("Everyday");

  await page.getByRole("button", { name: "Delete routine" }).click();
  await dialog.getByRole("button", { name: "Delete routine" }).click();
  await expect(page.getByText("Deleted Everyday. Travel is now your main routine.")).toBeVisible();
  await expect(chosenRoutine(page)).toHaveText("Travel");
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeFocused();
  const saved = await savedRoutine(page);
  expect(saved.routines.map((r: { id: string; isMain: boolean }) => [r.id, r.isMain])).toEqual([
    ["night", false],
    ["travel", true],
  ]);
  expect(saved.checkins.map((c: { routineId: string }) => c.routineId)).toEqual(["night"]);
});

test("failed writes show an error and leave saved data unchanged", async ({ page }) => {
  await seed(page, mainWith([stepSeed("dew-am", "daily-dew", "AM", 0)]));
  await gotoHydrated(page, "/routine?tab=builder");
  const before = await stored(page);
  await failWrites(page);

  await page.getByRole("button", { name: "Pause Daily Dew Moisturizer (AM)" }).click();
  await expect(page.getByText(SAVE_FAILED)).toBeVisible();
  await expect(stepItem(page, "Daily Dew Moisturizer (AM)")).not.toContainText("Paused");
  await tab(page, "Today").click();
  await page.getByRole("checkbox", { name: "Daily Dew Moisturizer (AM)" }).click();
  await expect(page.getByRole("checkbox", { name: "Daily Dew Moisturizer (AM)" })).not.toBeChecked();
  expect(await stored(page)).toBe(before);

  await gotoHydrated(page, "/products/balance-serum");
  await failWrites(page);
  const box = await openRoutineDialog(page);
  await box.getByRole("button", { name: "Add to routine" }).click();
  await expect(box.getByRole("status")).toHaveText(SAVE_FAILED);
  expect(await stored(page)).toBe(before);
});

test("routine changes keep saved shelves, and unavailable products are explained", async ({ page }) => {
  const shelves = (["owned", "wishlist", "liked", "disliked"] as const).map((id) => ({
    id,
    name: id[0].toUpperCase() + id.slice(1),
    description: "",
    kind: "default",
    items: id === "owned" ? [{ productId: "daily-dew", status: "in-use", addedAt: "2026-11-18T10:00:00.000Z" }] : [],
  }));
  await seed(page, mainWith([stepSeed("gone-am", "retired-product", "AM", 0)]), { shelves });
  await gotoHydrated(page, "/routine?tab=builder");
  await expect(stepItem(page, "Unavailable product (AM)")).toContainText("It’s no longer in the example catalog. You can remove it.");

  const box = (await openAdd(page)).getByRole("group", { name: "Add a product to My routine" });
  await box.getByLabel("Product").selectOption({ label: "Quiet Clay Mask" });
  await box.getByLabel("Evening (PM)").check();
  await box.getByRole("button", { name: "Add to routine" }).click();
  await expect(stepItem(page, "Quiet Clay Mask (PM)")).toBeVisible();
  await closeDialog(page, "Add a product");
  await page.getByRole("button", { name: "Remove Unavailable product (AM)" }).click();
  await expect(page.getByText("Removed Unavailable product (AM). Its past check-ins are kept.")).toBeVisible();
  await expect(page.getByText("Add a product for your morning routine.")).toBeVisible();

  const saved = JSON.parse((await stored(page)) as string);
  expect(saved.data.shelves).toEqual(shelves);
});

test("Reminder Lab saves preferences in this browser and says it's a preview", async ({ page }) => {
  await gotoHydrated(page, "/routine?tab=reminders");
  await expect(page.getByText("No email, SMS, calendar event or automatic reminder is sent from this preview.")).toBeVisible();
  await page.getByLabel("Reminder preference").check();
  await page.getByLabel("Morning", { exact: true }).fill("07:30");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByText("Saved on this device. Reminder delivery is not connected.")).toBeVisible();

  await gotoHydrated(page, "/routine?tab=reminders");
  await expect(page.getByLabel("Reminder preference")).toBeChecked();
  await expect(page.getByLabel("Morning", { exact: true })).toHaveValue("07:30");
  expect((await savedRoutine(page)).reminders).toEqual({ enabled: true, morning: "07:30", evening: "21:00" });
});

test.describe("local dates in New York", () => {
  test.use({ timezoneId: "America/New_York", locale: "en-US" });

  test("Today rolls over at local midnight, including the night the clocks go forward", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-03-08T04:58:00Z") }); // 23:58 EST on Saturday 7 March
    await seed(
      page,
      mainWith([
        stepSeed("dew-am", "daily-dew", "AM", 0, { frequency: "alternate-days", createdOn: "2026-03-07" }),
        stepSeed("serum-am", "balance-serum", "AM", 1),
      ]),
    );
    await gotoHydrated(page, "/routine");
    // The Today dashboard names the local day in its lead ("Your routine for Saturday, March 7.").
    const heading = page.getByText(/^Your routine for /);
    const dew = page.getByRole("checkbox", { name: "Daily Dew Moisturizer (AM)" });
    const serum = page.getByRole("checkbox", { name: "Balance Serum (AM)" });
    await expect(heading).toContainText("March 7");
    await dew.check();
    expect((await savedRoutine(page)).checkins).toEqual([
      { routineId: "main", stepId: "dew-am", localDate: "2026-03-07", kind: "scheduled" },
    ]);

    await page.clock.pauseAt(new Date("2026-03-08T05:00:30Z")); // 00:00:30 EST, Sunday 8 March
    await expect(heading).toContainText("March 8");
    await expect(dew).toHaveCount(0); // every other day, counted from 7 March
    await expect(serum).not.toBeChecked();
    await serum.check();

    await page.clock.pauseAt(new Date("2026-03-09T03:59:30Z")); // 23:59:30 EDT: still 8 March after a 23-hour day
    await expect(heading).toContainText("March 8");
    await expect(serum).toBeChecked();

    await page.clock.pauseAt(new Date("2026-03-09T04:00:30Z")); // 00:00:30 EDT, Monday 9 March
    await expect(heading).toContainText("March 9");
    await expect(dew).not.toBeChecked();
    await expect(serum).not.toBeChecked();

    await tab(page, "Progress").click();
    await expect(page.getByText("My routine: 2 scheduled and 0 flexible check-ins.")).toBeVisible();
    expect((await savedRoutine(page)).checkins.map((c: { localDate: string }) => c.localDate)).toEqual(["2026-03-07", "2026-03-08"]);
  });
});

const FOOTER = "Made with GlowNomi · fictional example products";
// Records every text drawn on a canvas, so a test can check exactly what an exported image shows.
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
const drawnText = (page: Page) => page.evaluate(() => [...new Set((window as unknown as { drawn: string[] }).drawn)]);
const clearDrawn = (page: Page) => page.evaluate(() => void ((window as unknown as { drawn: string[] }).drawn.length = 0));
const applyBoth = (form: Locator) => form.getByLabel("Apply these changes to both AM and PM");

test.describe("routine pairs and image export", { tag: "@phase5" }, () => {
  test("'apply to both' is offered for a pair added together, never for AM and PM added separately", async ({ page }) => {
    await seed(
      page,
      mainWith([
        stepSeed("dew-am", "daily-dew", "AM", 0, { pairId: "dew-am" }),
        stepSeed("dew-pm", "daily-dew", "PM", 0, { pairId: "dew-am" }),
        stepSeed("serum-am", "balance-serum", "AM", 1),
        stepSeed("serum-pm", "balance-serum", "PM", 1),
      ]),
    );
    await gotoHydrated(page, "/routine?tab=builder");
    await page.getByRole("button", { name: "Edit Balance Serum (PM)" }).click();
    const serum = page.getByRole("form", { name: "Edit Balance Serum (PM)" });
    await expect(applyBoth(serum)).toHaveCount(0);
    await serum.getByLabel("Notes").fill("PM only");
    await serum.getByRole("button", { name: "Save step" }).click();
    await expect(page.getByText("Saved Balance Serum (PM).")).toBeVisible();
    await expect(stepItem(page, "Balance Serum (PM)")).toContainText("Notes: PM only");
    await expect(stepItem(page, "Balance Serum (AM)")).not.toContainText("Notes:");
    await page.getByRole("button", { name: "Edit Daily Dew Moisturizer (AM)" }).click();
    const dew = page.getByRole("form", { name: "Edit Daily Dew Moisturizer (AM)" });
    await expect(applyBoth(dew)).not.toBeChecked();
    await dew.getByRole("button", { name: "Cancel" }).click();

    // The same rule for products added in the builder: one added for AM and then PM, another added with Both.
    const box = (await openAdd(page)).getByRole("group", { name: "Add a product to My routine" });
    await box.getByLabel("Product").selectOption({ label: "Quiet Clay Mask" });
    await box.getByLabel("Morning (AM)").check();
    await box.getByRole("button", { name: "Add to routine" }).click();
    await expect(stepItem(page, "Quiet Clay Mask (AM)")).toBeVisible();
    await box.getByLabel("Evening (PM)").check();
    await box.getByRole("button", { name: "Add to routine" }).click();
    await expect(stepItem(page, "Quiet Clay Mask (PM)")).toBeVisible();
    await box.getByLabel("Product").selectOption({ label: "Overnight Cushion Mask" });
    await box.getByLabel("Both").check();
    await box.getByRole("button", { name: "Add to routine" }).click();
    await expect(stepItem(page, "Overnight Cushion Mask (PM)")).toBeVisible();
    await closeDialog(page, "Add a product");

    await page.getByRole("button", { name: "Edit Quiet Clay Mask (PM)" }).click();
    const clay = page.getByRole("form", { name: "Edit Quiet Clay Mask (PM)" });
    await expect(clay).toBeVisible();
    await expect(applyBoth(clay)).toHaveCount(0);
    await clay.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Edit Overnight Cushion Mask (PM)" }).click();
    await expect(applyBoth(page.getByRole("form", { name: "Edit Overnight Cushion Mask (PM)" }))).not.toBeChecked();
  });

  test("removing a step keeps its recorded check-ins in Progress", async ({ page }) => {
    await seed(page, mainWith([stepSeed("dew-am", "daily-dew", "AM", 0)]));
    await gotoHydrated(page, "/routine");
    await page.getByRole("checkbox", { name: "Daily Dew Moisturizer (AM)" }).check();
    await expect(page.getByText("My routine: 1 of 1 scheduled steps done.")).toBeVisible();
    await tab(page, "My routine").click();
    await page.getByRole("button", { name: "Remove Daily Dew Moisturizer (AM)" }).click();
    await expect(page.getByText("Removed Daily Dew Moisturizer (AM). Its past check-ins are kept.")).toBeVisible();
    await tab(page, "Progress").click();
    await expect(page.getByText("My routine: 1 scheduled and 0 flexible check-ins.")).toBeVisible();
    await gotoHydrated(page, "/routine?tab=progress");
    await expect(page.getByText("My routine: 1 scheduled and 0 flexible check-ins.")).toBeVisible();
    const saved = await savedRoutine(page);
    expect(saved.routines[0].steps).toEqual([]);
    expect(saved.checkins).toEqual([expect.objectContaining({ routineId: "main", stepId: "dew-am", kind: "scheduled" })]);
  });

  test("an exported image shows only its title and product names, exactly as previewed", async ({ page }) => {
    await recordDrawnText(page);
    const data = routineData(
      [
        routineSeed(
          "main",
          "My routine",
          "2026-01-01T00:00:00.000Z",
          [
            stepSeed("dew-am", "daily-dew", "AM", 0, { notes: "Private note about my skin", frequency: "specific-days", days: [1] }),
            stepSeed("serum-am", "balance-serum", "AM", 1),
            stepSeed("clay-pm", "quiet-clay", "PM", 0, { paused: true }),
            stepSeed("cushion-pm", "overnight-cushion", "PM", 1),
            stepSeed("gone-pm", "retired-product", "PM", 2),
          ],
          true,
        ),
      ],
      [{ routineId: "main", stepId: "dew-am", localDate: "2026-11-17", kind: "scheduled" }],
    );
    await seed(page, { ...data, reminders: { enabled: true, morning: "06:45", evening: "21:00" } });
    await gotoHydrated(page, "/routine?tab=builder");
    await openShare(page);
    await page.getByRole("button", { name: "Preview image" }).click();
    const title = page.getByLabel("Image title");
    await expect(title).toBeFocused();
    await expect(title).toHaveValue("My routine");
    await title.fill("Weekday glow");

    const includes = page.getByText("This image includes only:").locator("..");
    await expect(includes.getByRole("listitem")).toHaveText([
      "The title “Weekday glow”",
      "Morning (AM): Daily Dew Moisturizer, Balance Serum",
      "Evening (PM): Overnight Cushion Mask",
    ]);
    await expect(includes).toContainText("Left out: 1 paused step and 1 product that’s no longer in the catalog.");
    await expect(includes).toContainText("It doesn’t include notes, schedules, check-ins, reminder settings, photos or anything about you.");

    const canvas = page.locator("canvas");
    await expect(page.getByRole("img", { name: "Preview of the list image" })).toBeVisible();
    expect(await canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height < 1350])).toEqual([1080, true]);
    await page.getByLabel("Cover").check();
    await expect(page.getByRole("img", { name: "Preview of the cover image" })).toBeVisible();
    await expect.poll(() => canvas.evaluate((c: HTMLCanvasElement) => c.height)).toBeGreaterThanOrEqual(1350);

    await clearDrawn(page);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download image" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("glownomi-routine.png");
    const png = await readFile(await file.path());
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(await canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height]));
    await expect(page.getByText("Your image download has started.")).toBeVisible();
    expect(await drawnText(page)).toEqual([
      "MY ROUTINE",
      "Weekday glow",
      "Morning (AM)",
      "Daily Dew Moisturizer",
      "Balance Serum",
      "Evening (PM)",
      "Overnight Cushion Mask",
      FOOTER,
    ]);
  });

  test("export handles a long title, a blank title, a failed export and an empty routine", async ({ page }) => {
    await recordDrawnText(page);
    await seed(
      page,
      routineData([
        routineSeed("main", "My routine", "2026-01-01T00:00:00.000Z", [stepSeed("dew-am", "daily-dew", "AM", 0)], true),
        routineSeed("rest", "Rest days", "2026-02-01T00:00:00.000Z", [stepSeed("clay-pm", "quiet-clay", "PM", 0, { paused: true })]),
      ]),
    );
    await gotoHydrated(page, "/routine?tab=builder");
    await openShare(page);
    await page.getByRole("button", { name: "Preview image" }).click();
    const title = page.getByLabel("Image title");
    const long = "A very long routine title that keeps going well past the limit for an exported image";
    await clearDrawn(page);
    await title.fill(long);
    await expect(title).toHaveValue(long.slice(0, 70));
    await expect(page.getByText(`The title “${long.slice(0, 70).trim()}”`)).toBeVisible();
    const lines = (await drawnText(page)).filter((t) => !["MY ROUTINE", "Morning (AM)", "1. Daily Dew Moisturizer", FOOTER].includes(t));
    expect(lines.length, `title lines: ${JSON.stringify(lines)}`).toBeGreaterThanOrEqual(2);
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(long.startsWith(lines.join(" ").replace(/…$/, "").trimEnd())).toBe(true);

    await title.fill("   ");
    await expect(page.getByText("Enter a title for the image.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Download image" })).toBeDisabled();

    await title.fill("Morning");
    await page.evaluate(() => {
      HTMLCanvasElement.prototype.toBlob = (callback: BlobCallback) => callback(null);
    });
    let downloads = 0;
    page.on("download", () => downloads++);
    await page.getByRole("button", { name: "Download image" }).click();
    await expect(page.getByText("This browser couldn’t create the image, so nothing was downloaded.")).toBeVisible();
    expect(downloads).toBe(0);

    await closeDialog(page, "Share your routine");
    await switchTo(page, "Rest days");
    await openShare(page);
    await page.getByRole("button", { name: "Preview image" }).click();
    await expect(page.getByText("There’s nothing to export yet. Add a product to Rest days first.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Download image" })).toHaveCount(0);
    await page.getByRole("dialog", { name: "Share your routine" }).getByRole("button", { name: "Close", exact: true }).last().click();
    await expect(page.getByRole("button", { name: "Preview image" })).toBeFocused();
  });
});
