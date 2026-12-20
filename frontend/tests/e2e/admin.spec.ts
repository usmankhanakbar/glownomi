import { expect, test, type Page } from "@playwright/test";
import { collectPageErrors, gotoHydrated } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const nav = (page: Page) => page.getByRole("navigation", { name: "Admin sections" });
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const area = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const go = (page: Page, label: string) => nav(page).getByRole("link", { name: label, exact: true }).click();
const EMAIL_ERROR = "Enter an email address like name@example.com.";

test.describe("admin demo", { tag: "@phase6-admin" }, () => {
  test("says it is a demo, and every section is reachable from its navigation", async ({ page }) => {
    await gotoHydrated(page, "/admin");
    await expect(main(page)).toContainText("Admin demo. Fictional data, with no sign-in and no real access control.");
    await expect(heading(page)).toHaveText("Overview");
    await expect(page.getByRole("list", { name: "Demo totals" }).getByRole("listitem")).toHaveCount(5);
    const sections: [string, string][] = [
      ["Catalog", "/admin/catalog"],
      ["Customers", "/admin/customers"],
      ["Content", "/admin/content"],
      ["Memberships", "/admin/memberships"],
      ["Team", "/admin/team"],
      ["Integrations", "/admin/integrations"],
      ["Settings", "/admin/settings"],
      ["Activity", "/admin/activity"],
      ["Overview", "/admin"],
    ];
    for (const [label, path] of sections) {
      await go(page, label);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(heading(page)).toHaveText(label);
      await expect(nav(page).getByRole("link", { name: label, exact: true })).toHaveAttribute("aria-current", "page");
    }
    expect((await page.goto("/admin/not-a-section"))?.status()).toBe(404);
  });

  test("customers: add with validation errors, then filter, search and see it in the activity log", async ({ page }) => {
    await gotoHydrated(page, "/admin/customers");
    const customers = area(page, "Customers");
    await customers.getByRole("button", { name: "Add customer" }).click();
    const form = page.getByRole("form", { name: "Add customer" });
    await expect(form).toContainText("No account is created and no email is sent.");
    await expect(form.getByLabel("Name")).toBeFocused();
    await form.getByRole("button", { name: "Save customer" }).click();
    await expect(form.getByText("Enter name.")).toBeVisible();
    await expect(form.getByText("Enter email.")).toBeVisible();

    await form.getByLabel("Name").fill("Casey Fictional");
    await form.getByLabel("Email").fill("rowan@example.com");
    await form.getByRole("button", { name: "Save customer" }).click();
    await expect(form.getByText("Another customer already uses this email.")).toBeVisible();
    await expect(form.getByLabel("Email")).toBeFocused();
    await form.getByLabel("Email").fill("casey@example.com");
    await form.getByLabel("Plan").selectOption("Premium (preview)");
    await form.getByRole("button", { name: "Save customer" }).click();
    await expect(customers.getByRole("status")).toHaveText("Added customer “Casey Fictional”.");

    const table = customers.getByRole("table");
    await expect(table.getByRole("row", { name: /Casey Fictional/ })).toContainText("Premium (preview)");
    await expect(table.locator("caption")).toHaveText("Showing 5 of 5");
    await customers.getByLabel("Filter by status").selectOption("Suspended");
    await expect(table.getByRole("rowheader")).toHaveText(["Jordan Demo"]);
    await customers.getByLabel("Filter by status").selectOption("");
    const search = customers.getByRole("searchbox", { name: "Search customers" });
    await search.fill("casey");
    await expect(table.getByRole("rowheader")).toHaveText(["Casey Fictional"]);
    await search.fill("nobody");
    await expect(customers).toContainText("Nothing matches your search.");

    await go(page, "Activity");
    await expect(page.getByRole("list", { name: "Activity entries" }).getByRole("listitem").first()).toContainText("Added customer “Casey Fictional”");
  });

  test("content and catalog items can be edited, import rows reviewed, and duplicates are refused", async ({ page }) => {
    await gotoHydrated(page, "/admin/content");
    const content = area(page, "Content");
    await content.getByRole("button", { name: "Edit Building a two-step routine" }).click();
    const form = page.getByRole("form", { name: "Edit Building a two-step routine" });
    await form.getByLabel("Title").fill("");
    await form.getByLabel("Status").selectOption("Published");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(form.getByText("Enter title.")).toBeVisible();
    await form.getByLabel("Title").fill("Building a two-step routine");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(content.getByRole("status")).toHaveText("Saved content item “Building a two-step routine”.");
    await content.getByLabel("Filter by status").selectOption("Published");
    await expect(content.getByRole("rowheader")).toHaveText(["Reading a partial ingredient list", "Building a two-step routine"]);

    await go(page, "Catalog");
    await page.getByRole("tab", { name: "Import review" }).click();
    const imports = area(page, "Import review");
    await expect(imports.getByRole("button", { name: /^Add/ })).toHaveCount(0);
    await imports.getByRole("button", { name: "Edit Petal Mist Toner" }).click();
    const review = page.getByRole("form", { name: "Edit Petal Mist Toner" });
    await review.getByLabel("Status").selectOption("Approved");
    await review.getByRole("button", { name: "Save changes" }).click();
    await expect(imports.getByRole("row", { name: /Petal Mist Toner/ })).toContainText("Approved");

    await page.getByRole("tab", { name: "Products" }).click();
    await area(page, "Products").getByRole("button", { name: "Add product" }).click();
    const add = page.getByRole("form", { name: "Add product" });
    await add.getByLabel("Name").fill("petal mist toner");
    await add.getByLabel("Brand").fill("Fern & Field");
    await add.getByRole("button", { name: "Save product" }).click();
    await expect(add.getByText("Another product already uses this name.")).toBeVisible();
  });

  test("the role preview limits editing, says roles aren't enforced, and is logged", async ({ page }) => {
    await gotoHydrated(page, "/admin/customers");
    const role = page.getByLabel("Role preview");
    await expect(main(page)).toContainText("Roles aren’t checked or enforced anywhere.");
    await role.selectOption({ label: "Viewer" });
    const customers = area(page, "Customers");
    await expect(customers).toContainText("Previewing as Viewer: this role can’t change customers.");
    await expect(customers.getByRole("button", { name: "Add customer" })).toBeDisabled();
    await expect(customers.getByRole("button", { name: "Edit Rowan Example" })).toBeDisabled();

    await role.selectOption({ label: "Content manager" });
    await go(page, "Content");
    await expect(area(page, "Content").getByRole("button", { name: "Add content item" })).toBeEnabled();
    await go(page, "Settings");
    await expect(page.getByRole("button", { name: "Save settings" })).toBeDisabled();
    await go(page, "Activity");
    const entries = page.getByRole("list", { name: "Activity entries" }).getByRole("listitem");
    await expect(entries.nth(0)).toContainText("Switched the role preview to Content manager");
    await expect(entries.nth(1)).toContainText("Switched the role preview to Viewer");
  });

  test("integrations stay unconnected, settings validate, and nothing reaches the customer app's storage", async ({ page }) => {
    await gotoHydrated(page, "/admin/integrations");
    await page.getByRole("button", { name: "Preview connect Payments" }).click();
    await expect(main(page)).toContainText("Preview only: no connection to Payments was made and no credentials were requested.");
    await expect(page.getByRole("row", { name: /^Payments/ })).toContainText("Not connected");

    await go(page, "Settings");
    const form = page.getByRole("form", { name: "Platform settings" });
    await form.getByLabel("Site name").fill("");
    await form.getByLabel("Support email").fill("not-an-email");
    await form.getByRole("button", { name: "Save settings" }).click();
    await expect(form.getByText("Enter a site name.")).toBeVisible();
    await expect(form.getByText(EMAIL_ERROR)).toBeVisible();
    await expect(form.getByLabel("Site name")).toBeFocused();
    await form.getByLabel("Site name").fill("GlowNomi demo admin");
    await form.getByLabel("Support email").fill("help@example.com");
    await form.getByRole("button", { name: "Save settings" }).click();
    await expect(form.getByRole("status")).toHaveText("Settings saved for this demo session. Nothing changed outside the admin demo.");

    const stored = await page.evaluate(() => ({ local: localStorage.length, all: JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]) }));
    expect(stored.local).toBe(0);
    expect(stored.all).not.toContain("help@example.com");
    await page.reload();
    await expect(page.getByRole("form", { name: "Platform settings" }).getByLabel("Site name")).toHaveValue("GlowNomi (admin demo)");
  });

  test("admin pages fit a 360px screen and load without console errors", async ({ page, isMobile }) => {
    test.skip(isMobile, "Checked once, on the desktop project, at the narrowest baseline width.");
    const pageErrors = collectPageErrors(page);
    await page.setViewportSize({ width: 360, height: 800 });
    for (const path of ["/admin", "/admin/catalog", "/admin/customers", "/admin/memberships", "/admin/integrations", "/admin/settings", "/admin/activity"]) {
      await gotoHydrated(page, path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} overflow in px`).toBeLessThanOrEqual(0);
    }
    expect(pageErrors()).toEqual([]);
  });
});
