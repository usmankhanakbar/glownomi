import { expect, test, type Page } from "@playwright/test";
import { collectPageErrors, gotoHydrated, waitForSavedData } from "./helpers";

// Fictional test values only.
const KEY = "glownomi:saved-data";
const PASSWORD = "glow-Demo-2026!";
const EMAIL = "demo@example.com";

const main = (page: Page) => page.getByRole("main");
const savedData = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null")?.data ?? null, KEY);

// Records console output and requests, so a test can prove secrets never left the form.
function watch(page: Page) {
  const logs: string[] = [];
  const requests: string[] = [];
  page.on("console", (message) => logs.push(message.text()));
  page.on("request", (request) => requests.push(`${request.method()} ${request.url()} ${request.postData() ?? ""}`));
  return { logs, requests };
}

async function expectNoTrace(page: Page, watched: ReturnType<typeof watch>, secrets: string[]) {
  const kept = await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie]));
  for (const secret of secrets) {
    for (const [where, text] of [["URL", page.url()], ["storage", kept], ["console", watched.logs.join("\n")], ["requests", watched.requests.join("\n")]]) {
      expect(text, `${where} must not contain the test value`).not.toContain(secret);
      expect(text, `${where} must not contain the encoded test value`).not.toContain(encodeURIComponent(secret));
    }
  }
  expect(watched.requests.filter((r) => r.startsWith("POST") || !r.includes("//localhost:3100/")), "no POST or off-site request").toEqual([]);
}

async function seed(page: Page, data: object) {
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem("e2e-seeded")) return;
      localStorage.setItem(key, value);
      sessionStorage.setItem("e2e-seeded", "1");
    },
    [KEY, JSON.stringify({ version: 1, data })] as const,
  );
}

test.describe("customer demos", { tag: "@phase6-customer" }, () => {
  test("beauty preferences save locally, show on the profile beside its shelf cards, and survive a reload", async ({ page }) => {
    await gotoHydrated(page, "/account");
    await expect(main(page)).toContainText("demo.member@example.com");
    const form = page.getByRole("region", { name: "Beauty preferences" });
    await form.getByLabel("Skin type").selectOption({ label: "Dry" });
    await form.getByRole("group", { name: "Concerns" }).getByLabel("Dryness").check();
    await form.getByRole("group", { name: "Ingredients to avoid" }).getByLabel("Kaolin").check();
    await form.getByRole("group", { name: "Interests" }).getByLabel("Sun care").check();
    await form.getByRole("button", { name: "Save preferences" }).click();
    await expect(form.getByRole("status")).toHaveText("Preferences saved in this browser.");
    expect(await savedData(page)).toEqual({ beautyProfile: { skinType: "dry", concerns: ["dryness"], avoid: ["kaolin"], interests: ["sun-care"] } });

    await page.reload();
    await expect(form.getByLabel("Skin type")).toHaveValue("dry");
    await expect(form.getByRole("group", { name: "Interests" }).getByLabel("Sun care")).toBeChecked();

    await gotoHydrated(page, "/profile");
    const summary = page.getByRole("region", { name: "Beauty preferences" });
    await expect(summary.getByRole("definition")).toHaveText(["Dry", "Dryness", "Kaolin", "Sun care"]);
    const owned = main(page).getByRole("listitem").filter({ hasText: "Owned" });
    await expect(owned).toContainText("0 products");
    await owned.getByRole("link", { name: "Owned" }).click();
    await expect(page).toHaveURL(/\/shelves\/owned$/);

    await gotoHydrated(page, "/profile");
    await summary.getByRole("link", { name: "Edit your beauty preferences" }).click();
    await expect(page).toHaveURL(/\/account#beauty-preferences$/);
    await form.getByRole("button", { name: "Clear preferences" }).click();
    await expect(form.getByRole("status")).toHaveText("Preferences cleared.");
    expect((await savedData(page)).beautyProfile).toEqual({ concerns: [], avoid: [], interests: [] });
  });

  test("a preference save the browser refuses shows an error and changes nothing", async ({ page }) => {
    await gotoHydrated(page, "/account");
    await waitForSavedData(page);
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("Storage is full", "QuotaExceededError");
      };
    });
    const form = page.getByRole("region", { name: "Beauty preferences" });
    await form.getByRole("group", { name: "Concerns" }).getByLabel("Dullness").check();
    await form.getByRole("button", { name: "Save preferences" }).click();
    await expect(form.getByRole("status")).toHaveText("This browser couldn’t save your preferences, so nothing changed.");
    expect(await savedData(page)).toBeNull();
  });

  test("sign-in validates, shows and hides the password, and keeps it out of the URL, storage, logs and requests", async ({ page }) => {
    const watched = watch(page);
    await gotoHydrated(page, "/sign-in");
    await expect(main(page)).toContainText("No account is created, no email is sent and passwords are never stored.");
    const form = page.getByRole("form", { name: "Sign in" });
    const email = form.getByLabel("Email");
    const password = form.getByLabel("Password", { exact: true });
    expect([await email.getAttribute("name"), await password.getAttribute("name")]).toEqual([null, null]);

    await form.getByRole("button", { name: "Sign in" }).click();
    await expect(form.getByText("Enter an email address like name@example.com.")).toBeVisible();
    await expect(form.getByText("Enter your password.")).toBeVisible();
    await expect(email).toBeFocused();

    await email.fill(EMAIL);
    await password.fill(PASSWORD);
    await expect(password).toHaveAttribute("type", "password");
    await form.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await form.getByRole("button", { name: "Hide password" }).click();
    await expect(password).toHaveAttribute("type", "password");
    await form.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Sign-in preview complete" })).toBeFocused();
    await expect(main(page)).toContainText("Sign-in isn’t connected, so you aren’t signed in.");
    await expectNoTrace(page, watched, [PASSWORD, EMAIL]);
  });

  test("sign-up gives strength feedback, catches a mismatch and creates nothing", async ({ page }) => {
    const watched = watch(page);
    await gotoHydrated(page, "/sign-up");
    const form = page.getByRole("form", { name: "Create a demo account" });
    const password = form.getByLabel("Password", { exact: true });
    await expect(form.getByText("Strength: nothing entered yet")).toBeVisible();
    await password.fill("short");
    await expect(form.getByText("Strength: Weak")).toBeVisible();
    await password.fill("longenoughpassword1");
    await expect(form.getByText("Strength: Fair")).toBeVisible();
    await expect(form.getByText("Missing: A symbol, such as ! or #")).toBeVisible();
    await password.fill(PASSWORD);
    await expect(form.getByText("Strength: Strong")).toBeVisible();

    await form.getByLabel("Name").fill("Sam Sample");
    await form.getByLabel("Email").fill(EMAIL);
    await form.getByLabel("Confirm password", { exact: true }).fill(`${PASSWORD}x`);
    await form.getByRole("button", { name: "Create demo account" }).click();
    await expect(form.getByText("The two passwords don’t match.")).toBeVisible();
    await expect(form.getByLabel("Confirm password", { exact: true })).toBeFocused();
    await form.getByLabel("Confirm password", { exact: true }).fill(PASSWORD);
    await form.getByRole("button", { name: "Create demo account" }).click();
    await expect(main(page)).toContainText("No account was created, no email was sent and none of the details were saved.");
    await expectNoTrace(page, watched, [PASSWORD, `${PASSWORD}x`, EMAIL, "Sam Sample"]);
  });

  test("password reset asks for a code, then a new password, and changes nothing", async ({ page }) => {
    const watched = watch(page);
    await gotoHydrated(page, "/forgot-password");
    const request = page.getByRole("form", { name: "Reset your password" });
    await request.getByRole("button", { name: "Get a demo reset code" }).click();
    await expect(request.getByText("Enter an email address like name@example.com.")).toBeVisible();
    await request.getByLabel("Email").fill(EMAIL);
    await request.getByRole("button", { name: "Get a demo reset code" }).click();

    const verify = page.getByRole("form", { name: "Choose a new password" });
    await expect(verify).toContainText("No email was sent. In this preview, use the code 123456.");
    await verify.getByLabel("Reset code").fill("000000");
    await verify.getByLabel("New password", { exact: true }).fill("short");
    await verify.getByLabel("Confirm new password", { exact: true }).fill("short");
    await verify.getByRole("button", { name: "Reset password" }).click();
    await expect(verify.getByText("That code doesn’t match. In this preview the code is 123456.")).toBeVisible();
    await expect(verify.getByText(/^Your password still needs:/)).toBeVisible();
    await verify.getByLabel("Reset code").fill("123456");
    await verify.getByLabel("New password", { exact: true }).fill(PASSWORD);
    await verify.getByLabel("Confirm new password", { exact: true }).fill(PASSWORD);
    await verify.getByRole("button", { name: "Reset password" }).click();
    await expect(main(page)).toContainText("No password was changed or saved, and no email was sent.");
    await expectNoTrace(page, watched, [PASSWORD, EMAIL]);
  });

  test("contact validates, then previews the message without sending or saving it", async ({ page }) => {
    const watched = watch(page);
    const message = "Testing the contact preview with fictional text.";
    await gotoHydrated(page, "/contact");
    const form = page.getByRole("form", { name: "Contact GlowNomi" });
    await form.getByRole("button", { name: "Preview message" }).click();
    await expect(form.getByText("Enter your name.")).toBeVisible();
    await expect(form.getByText("Choose a topic.")).toBeVisible();
    await expect(form.getByText("Write at least 20 characters (0 so far).")).toBeVisible();
    await expect(form.getByLabel("Your name")).toBeFocused();

    await form.getByLabel("Your name").fill("Sam Sample");
    await form.getByLabel("Email").fill(EMAIL);
    await form.getByLabel("Topic").selectOption("Accessibility");
    await form.getByLabel("Message").fill(message);
    await form.getByRole("button", { name: "Preview message" }).click();
    const preview = page.getByRole("status").filter({ hasText: "Preview only: your message wasn’t sent" });
    await expect(preview).toContainText("nothing was sent or saved");
    await expect(preview).toContainText(message);
    await expectNoTrace(page, watched, [message, EMAIL, "Sam Sample"]);
    await preview.getByRole("button", { name: "Write another message" }).click();
    await expect(page.getByRole("form", { name: "Contact GlowNomi" }).getByLabel("Message")).toHaveValue("");
  });

  test("About explains what GlowNomi and this prototype are", async ({ page }) => {
    await gotoHydrated(page, "/about");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Beauty discovery, made clearer.");
    for (const name of ["What GlowNomi is", "About this prototype", "Planned, not built yet"]) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    }
    await expect(main(page)).toContainText("doesn’t give medical advice");
  });

  test("the skin tools use the example catalog and label every result illustrative", async ({ page }) => {
    await seed(page, { beautyProfile: { concerns: [], avoid: ["kaolin"], interests: [] } });
    await gotoHydrated(page, "/tools");
    await main(page).getByRole("link", { name: "Ingredient explorer" }).click();
    await expect(page).toHaveURL(/\/tools\/ingredients$/);
    const search = page.getByRole("searchbox", { name: "Search example ingredients" });
    await search.fill("zzz");
    await expect(main(page)).toContainText("No example ingredient matches “zzz”.");
    await search.fill("kao");
    await page.getByRole("button", { name: "Kaolin" }).click();
    const kaolin = page.getByRole("region", { name: "Kaolin" });
    await expect(kaolin).toContainText("Illustrative result");
    await expect(kaolin.getByRole("link")).toHaveText(["Quiet Clay Mask"]);
    await expect(kaolin).toContainText("Can’t check Everyday Mineral SPF: ingredient list unavailable.");

    await gotoHydrated(page, "/tools/alternatives");
    await page.getByLabel("Product").selectOption({ label: "Daily Dew Moisturizer" });
    const alternatives = page.getByRole("region", { name: "Alternatives to Daily Dew Moisturizer" });
    await expect(alternatives).toContainText("Illustrative result");
    await alternatives.getByRole("link", { name: "Compare Calm Barrier Balm with Daily Dew Moisturizer" }).click();
    await expect(page).toHaveURL(/\/compare\/daily-dew\/calm-barrier$/);

    await gotoHydrated(page, "/tools/flags");
    await page.getByRole("button", { name: "Use my saved list" }).click();
    await expect(page.getByRole("group", { name: "Ingredients to look out for" }).getByLabel("Kaolin")).toBeChecked();
    await expect(main(page)).toContainText("Using the 1 ingredient saved in your preferences.");
    const flags = page.getByRole("region", { name: "What the example lists say" });
    await expect(flags).toContainText("Illustrative label check");
    await expect(flags).toContainText("Mentions a chosen ingredient (1)");
    await expect(flags).toContainText("Quiet Clay Mask: lists Kaolin");
    await expect(flags).toContainText("Can’t check (1)");

    const response = await page.goto("/tools/not-a-tool");
    expect(response?.status()).toBe(404);
  });

  test("Premium shows TBD prices and entitlements, and its checkout takes no payment", async ({ page }) => {
    const watched = watch(page);
    await gotoHydrated(page, "/premium");
    await expect(main(page)).toContainText("Price TBD");
    await expect(page.getByRole("row", { name: /^Reminder Lab/ }).getByRole("cell")).toHaveText([
      "Preview · final availability TBD",
      "Preview · final availability TBD",
    ]);
    expect(await main(page).innerText()).not.toMatch(/\$\s?\d/);

    await main(page).getByRole("link", { name: "Preview checkout" }).click();
    await expect(page).toHaveURL(/\/premium\/checkout$/);
    await expect(main(page).locator('input:not([type="radio"]), select, textarea')).toHaveCount(0);
    await page.getByLabel(/^Yearly/).check();
    await expect(page.getByRole("region", { name: "Order summary" })).toContainText("Yearly");
    await page.getByRole("button", { name: "Complete preview" }).click();
    await expect(main(page)).toContainText("No payment was taken, no subscription was created and Premium wasn’t activated.");
    await expectNoTrace(page, watched, []);
    expect(await savedData(page)).toBeNull();
  });

  test("the new pages load without console errors and fit a 360px screen", async ({ page, isMobile }) => {
    test.skip(isMobile, "Checked once, on the desktop project, at the narrowest baseline width.");
    const pageErrors = collectPageErrors(page);
    await page.setViewportSize({ width: 360, height: 800 });
    const paths = ["/account", "/profile", "/sign-in", "/sign-up", "/forgot-password", "/about", "/contact", "/tools", "/tools/flags", "/premium", "/premium/checkout"];
    for (const path of paths) {
      await gotoHydrated(page, path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} overflow in px`).toBeLessThanOrEqual(0);
    }
    expect(pageErrors()).toEqual([]);
  });
});
