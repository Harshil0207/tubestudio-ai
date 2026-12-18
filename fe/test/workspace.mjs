import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { randomUUID } from "node:crypto";

test("local signup, profile persistence, sign-out and demo", async (t) => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    baseURL: process.env.TEST_ORIGIN || "http://localhost:3000",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  const email = "studio-test-" + randomUUID() + "@example.com";
  const password = randomUUID();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const credentials = async () => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
  };
  await page.goto("/dashboard");
  await page.waitForURL("**/login");
  await page.goto("/register");
  await page.getByLabel("Creator name").fill("Alex");
  await credentials();
  await click("Create account");
  await page.waitForURL("**/settings");
  await page.waitForSelector("main[data-ready=true]");
  await page.getByLabel("Channel niche").fill("Programming");
  assert.equal(
    await page.getByLabel("Channel niche").inputValue(),
    "Programming"
  );
  await click("Save preferences");
  await page.getByText("Preferences saved").waitFor();
  await click("Sign out");
  await page.waitForURL("**/login");
  await credentials();
  await click("Sign in");
  await page.waitForURL("**/dashboard");
  await page.getByText("Programming").waitFor();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 880 });
    for (const path of [
      "/",
      "/dashboard",
      "/settings",
      "/login",
      "/register",
      "/demo",
    ]) {
      await page.goto(path);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
        path
      );
    }
  }
  await page
    .frameLocator("iframe")
    .getByText("Channel dashboard", { exact: true })
    .waitFor();
  assert.deepEqual(errors, []);
});
