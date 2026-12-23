import { chromium } from "playwright";
import { createServer } from "vite";
process.env.NODE_ENV = "test";
const { app } = await import("../api/dist/app.js");
const { db } = await import("../api/dist/db.js");
const api = app.listen(3000, "127.0.0.1");
const web = await createServer({ root: process.cwd() });
await web.listen();
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => console.log(e.message));
  await page.goto("http://127.0.0.1:5173");

  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = (label, value) => page.getByLabel(label).first().fill(value);
  const shot = (name) => page.screenshot({ path: `../../.local/${name}.png` });
  const email = `${crypto.randomUUID()}@example.org`,
    pass = crypto.randomUUID();
  await page.getByText("Welcome back").waitFor();
  await page.keyboard.press("Tab");
  if (!(await page.locator("input:focus-visible").count()))
    throw Error("keyboard focus");
  await shot("signin");
  await click("Create an account");
  await fill("Full name", "Maya Turner");
  await fill("Email address", email);
  await fill("Password", pass);
  await click("Create account");
  await page.getByText(/Account created/).waitFor();
  await fill("Email address", email);
  await fill("Password", pass);
  await click("Sign in");
  await page.getByText("My requests").first().waitFor();
  await page.getByText("No requests found").waitFor();
  await page.setViewportSize({ width: 360, height: 780 });
  await shot("empty");
  await click("New request");
  await shot("form");
  await fill("Title", `Unable to connect to VPN ${"x".repeat(120)}`);
  await fill("Description", "The client stops at 60%.");
  await click("Submit request");
  await page.getByText(`Unable to connect to VPN ${"x".repeat(120)}`).click();
  if (
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  )
    throw Error("Long title overflow");
  await click("Edit request");
  await fill("Title", "VPN keeps disconnecting");
  await click("Save changes");
  await page.getByText("VPN keeps disconnecting").click();
  page.once("dialog", (d) => d.accept());
  await click("Cancel request");
  await page.locator(".row .CANCELLED").waitFor();
  await shot("phone");
  await page.setViewportSize({ width: 1280, height: 820 });

  const title = `Invoice download unavailable ${crypto.randomUUID().slice(0, 6)}`;
  await click("New request");
  await fill("Title", title);
  await fill("Description", "Please restore access to monthly reports.");
  await click("Submit request");
  await page.getByText(title).waitFor();
  await click("Sign out");

  const admin = `${crypto.randomUUID()}@example.org`;
  const account = await db.user.findUniqueOrThrow({ where: { email } });
  await db.user.create({
    data: {
      email: admin,
      name: "Alex Morgan",
      passwordHash: account.passwordHash,
      role: "ADMIN",
    },
  });
  await page.getByText("Welcome back").waitFor();
  await fill("Email address", admin);
  await fill("Password", pass);
  await click("Sign in");
  await page.getByText("Service queue").waitFor();
  await page.getByText(title).click();
  await click("Start work");
  await page
    .locator(".row")
    .filter({ hasText: title })
    .locator(".IN_PROGRESS")
    .waitFor();
  await page.getByText(title).click();
  await click("Resolve");
  await page
    .locator(".row")
    .filter({ hasText: title })
    .locator(".RESOLVED")
    .waitFor();
  await page.waitForTimeout(400);
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    if (
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )
    )
      throw Error(`Overflow at ${width}`);
    await shot(`queue${width}`);
  }
  await shot("admin");
  await page.setViewportSize({ width: 360, height: 780 });
  await click("Users");
  const target = page.locator(".account").filter({ hasText: email });
  page.once("dialog", (d) => d.accept());
  await target.waitFor();
  await shot("users");
  await target.getByText("Deactivate").click();
  await target.getByText("Inactive").waitFor();
  page.once("dialog", (d) => d.accept());
  await target.getByText("Activate", { exact: true }).click();
  await target.getByText("Active", { exact: true }).waitFor();

  await click("Queue");
  await page.route("**/api/requests?*", (r) =>
    r.fulfill({ status: 500, json: { message: "Test interruption" } }),
  );
  await fill("Search requests", "unavailable");
  await page.getByRole("alert").waitFor();
  await page.unroute("**/api/requests?*");
  await click("Retry");
  await page.getByText(title).waitFor();
  await click("Sign out");
  await page.getByText("Welcome back").waitFor();
  console.log("Browser passed");
} finally {
  await browser.close();
  await web.close();
  api.close();
  await db.$disconnect();
}
