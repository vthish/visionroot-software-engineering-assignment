import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium } from "playwright";
import { createServer } from "vite";
process.env.NODE_ENV = "test";
const webPort = Number(process.env.QA_WEB_PORT ?? 15173);
process.env.APP_ORIGIN = `http://127.0.0.1:${webPort}`;
const { app } = await import("../api/dist/app.js");
const { db } = await import("../api/dist/db/client.js");
const api = app.listen(0, "127.0.0.1");
await once(api, "listening");
const web = await createServer({
  root: process.cwd(),
  cacheDir: "../../.local/vite-qa",
  server: {
    port: webPort,
    proxy: { "/api": `http://127.0.0.1:${api.address().port}` },
  },
});
await web.listen();
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  const expected = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("requestfailed", (r) =>
    errors.push([r.url(), r.failure()?.errorText]),
  );
  page.on("response", (r) => {
    if (r.status() < 400) return;
    const path = new URL(r.url()).pathname;
    if (
      (r.status() === 401 && path === "/api/auth/me") ||
      (r.status() === 401 && path === "/api/auth/login") ||
      (r.status() === 500 && path === "/api/requests")
    )
      expected.push(r.status());
    else errors.push([r.status(), path]);
  });
  const consoleErrors = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push([m.location().url, m.text()]);
  });
  await page.goto(process.env.APP_ORIGIN);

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
  const sizes = [
    [360, 800],
    [390, 844],
    [768, 1024],
    [1366, 768],
    [1920, 1080],
  ];
  async function layouts(screen) {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      const issues = await page.evaluate(() => {
        const problems = [];
        if (document.documentElement.scrollWidth > innerWidth)
          problems.push("page overflow");
        for (const el of document.querySelectorAll(
          "button, input,select,textarea,summary,nav,.badge,.row>span",
        )) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          if (
            r.left < -1 ||
            r.right > innerWidth + 1 ||
            el.scrollWidth > el.clientWidth + 2
          )
            problems.push(el.outerHTML.slice(0, 60));
          if (parseFloat(getComputedStyle(el).fontSize) < 12)
            problems.push("small text");
        }
        for (const group of document.querySelectorAll(
          "header,nav,.tools,.row,footer,.actions,.account,.auth form",
        )) {
          const rects = Array.from(group.children, (c) =>
            c.getBoundingClientRect(),
          ).filter((r) => r.width);
          for (const [i, a] of rects.entries())
            for (const b of rects.slice(i + 1)) {
              if (
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
              )
                problems.push(group.className);
            }
        }
        return problems;
      });
      await shot(`${screen}-${width}`);
      assert.deepEqual(issues, [], `${screen} ${width}: ${issues.join(",")}`);
    }
    console.log(screen, "passed all five viewports");
  }
  const toggle = async (id) => {
    const input = page.locator(`#${id}`);
    const button = page.locator(`[aria-controls="${id}"]`);
    assert.equal(await input.getAttribute("type"), "password");
    await input.fill(pass);
    await button.click();
    assert.equal(await input.getAttribute("type"), "text");
    assert.ok(await input.evaluate((el) => document.activeElement === el));
    assert.ok((await button.getAttribute("aria-label")).startsWith("Hide"));
    await page.keyboard.press("Tab");
    assert.ok(await button.evaluate((el) => document.activeElement === el));
    await page.keyboard.press("Space");
    assert.equal(await input.getAttribute("type"), "password");
    assert.ok((await input.inputValue()) === pass);
    assert.ok(await input.evaluate((el) => document.activeElement === el));
  };
  await layouts("login");
  await fill("Email address", email);
  await toggle("password");
  await click("Sign in");
  await page
    .getByRole("alert")
    .filter({ hasText: "Invalid email or password" })
    .waitFor();

  await click("Create an account");
  await layouts("register");
  await fill("Full name", "Maya Turner");
  await fill("Email address", email);
  await toggle("password");
  await toggle("confirm");
  await fill("Confirm password", crypto.randomUUID());
  await click("Create account");
  await page.getByText("Passwords do not match.").waitFor();
  await fill("Confirm password", pass);
  await click("Create account");
  await page.getByText(/Account created/).waitFor();
  // Hold only the first real list request until the loading state has been observed.
  const loading = Promise.withResolvers();
  await page.route(
    "**/api/requests?*",
    async (route) => {
      await loading.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await fill("Email address", email);
  await fill("Password", pass);
  await click("Sign in");
  await page.getByText("My requests").first().waitFor();
  await page.getByText("Loading requests...").waitFor();
  loading.resolve();
  await page.getByText("No requests found").waitFor();
  await layouts("empty");
  await page.setViewportSize({ width: 360, height: 800 });
  await shot("empty");
  await click("New request");
  await layouts("form");
  await click("Submit request");
  assert.ok(await page.locator("input[name=title]:invalid").count());
  await fill("Title", "    ");
  await fill("Description", "Sample");
  await click("Submit request");
  await page.getByRole("alert").waitFor();
  await page.setViewportSize({ width: 360, height: 800 });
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
  await layouts("customer");
  await page.setViewportSize({ width: 1280, height: 820 });

  const title = `Invoice download unavailable ${crypto.randomUUID().slice(0, 6)}`;
  await click("New request");
  await fill("Title", title);
  await fill("Description", "Please restore access to monthly reports.");
  await click("Submit request");
  await page.getByText(title).waitFor();
  const other = await db.user.create({
    data: {
      email: `${crypto.randomUUID()}@example.org`,
      name: "Jon Davis",
      passwordHash: (await db.user.findUniqueOrThrow({ where: { email } }))
        .passwordHash,
    },
  });
  const batch = `Office ${crypto.randomUUID().slice(0, 8)}`;
  const names = [
    "Printer offline",
    "Headset replacement",
    "Teams call delay",
    "Missing order receipt",
    "Report access",
    "Calendar sync",
    "Shared drive access",
    "Data export",
    "VPN disconnects",
    "New monitor",
    "Update billing contact",
    "Keyboard repair",
  ];
  await db.serviceRequest.createMany({
    data: names.map((name, i) => ({
      ownerId: other.id,
      title: name,
      description: batch,
      priority: i % 2 ? "HIGH" : "LOW",
      category: i % 3 ? "Technical" : "Billing",
      createdAt: new Date(Date.now() - 100000 - i * 86400000),
    })),
  });
  const foreign = await db.serviceRequest.findFirstOrThrow({
    where: { ownerId: other.id },
  });
  const headers = {
    Origin: process.env.APP_ORIGIN,
    "X-VisionRoot": "web",
    "If-Match": "1",
  };
  const path = `${process.env.APP_ORIGIN}/api/requests/${foreign.id}`;
  assert.equal((await page.request.get(path)).status(), 404);
  assert.equal(
    (
      await page.request.patch(path, { headers, data: { title: "Denied" } })
    ).status(),
    404,
  );
  assert.equal(
    (
      await page.request.patch(`${path}/status`, {
        headers,
        data: { status: "CANCELLED" },
      })
    ).status(),
    404,
  );
  await fill("Search requests", batch);
  await page.getByText("No requests found").waitFor();
  await click("Sign out");
  await page.getByText("Welcome back").waitFor();
  assert.equal(
    (await page.request.get(`${process.env.APP_ORIGIN}/api/auth/me`)).status(),
    401,
  );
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
  const rows = page.locator("button.row");
  await page.getByText(title).click();
  await page.getByRole("dialog").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Resolve", exact: true }).count(),
    0,
  );
  const item = await db.serviceRequest.findFirstOrThrow({
    where: { title, ownerId: account.id },
  });
  assert.equal(
    (
      await page.request.patch(
        `${process.env.APP_ORIGIN}/api/requests/${item.id}/status`,
        { headers, data: { status: "RESOLVED" } },
      )
    ).status(),
    409,
  );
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
  await fill("Search requests", batch);
  await page.getByText("12 requests", { exact: true }).waitFor();
  assert.equal(await rows.count(), 10);
  assert.ok((await rows.first().innerText()).includes(names[0]));
  await click("Next");
  await page.getByText(names[11], { exact: false }).first().waitFor();
  assert.equal(await rows.count(), 2);
  await click("Previous");
  await rows.filter({ hasText: names[0] }).waitFor();
  await click("Newest");
  await rows.filter({ hasText: names[11] }).waitFor();
  assert.ok((await rows.first().innerText()).includes(names[11]));
  await page.locator("summary").click();
  for (const [i, v] of ["PENDING", "HIGH", "Technical"].entries())
    await page.locator("details select").nth(i).selectOption(v);
  await page.getByText("4 requests", { exact: true }).waitFor();
  assert.equal(await rows.count(), 4);
  await page.locator("summary").click();
  await layouts("queue");
  await page.locator("summary").click();
  await click("Clear all");
  await page.getByText(title).waitFor();
  assert.equal(await page.locator("details[open]").count(), 0);
  await page.locator("summary").click();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("details[open]").count(), 0);
  await shot("clear-filters");
  await layouts("unfiltered");
  await page.setViewportSize({ width: 360, height: 800 });
  await click("Users");
  const target = page.locator(".account").filter({ hasText: email });
  page.once("dialog", (d) => d.accept());
  await target.waitFor();
  await layouts("users");
  const userPage = await browser.newPage();
  const login = () =>
    userPage.request.post(`${process.env.APP_ORIGIN}/api/auth/login`, {
      headers,
      data: { email, password: pass },
    });
  assert.equal((await login()).status(), 200);
  await userPage.goto(process.env.APP_ORIGIN);
  await userPage.getByText("My requests").waitFor();
  await target.getByText("Deactivate").click();
  await target.getByText("Inactive").waitFor();
  await userPage.reload();
  await userPage.getByText("Welcome back").waitFor();
  assert.equal((await login()).status(), 401);
  page.once("dialog", (d) => d.accept());
  await target.getByText("Activate", { exact: true }).click();
  await target.getByText("Active", { exact: true }).waitFor();

  assert.equal(
    (
      await userPage.request.get(`${process.env.APP_ORIGIN}/api/auth/me`)
    ).status(),
    401,
  );
  assert.equal((await login()).status(), 200);
  await userPage.close();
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
  console.log({ errors, consoleErrors, expected });
  assert.deepEqual(errors, []);
  for (const [url, message] of consoleErrors) {
    assert.ok(
      url.includes("/api/") &&
        message.includes("Failed to load resource") &&
        expected.some((code) => message.includes(String(code))),
      message,
    );
  }
  assert.deepEqual(expected, [401, 401, 500]);
  console.log("Browser passed");
} finally {
  await browser.close();
  await web.close();
  api.close();
  await db.$disconnect();
}
