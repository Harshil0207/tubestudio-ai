import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { randomUUID } from "node:crypto";
test("workspace pages, draft continuity and local approval", async (t) => {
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
  const routes =
    "dashboard videos analytics channel discover ideas scripts thumbnails video-studio calendar competitors publishing settings connect onboarding subscription".split(
      " "
    );
  for (const route of ["scripts", "publishing"]) {
    await page.goto("/" + route);
    await page.waitForURL("**/login");
  }
  await page.goto("/register");
  await page.getByLabel("Creator name").fill("Alex");
  await page
    .getByLabel("Email")
    .fill("studio-test-" + randomUUID() + "@example.com");
  await page.getByLabel("Password").fill(randomUUID());
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/settings");
  await page.goto("/dashboard");
  await page.getByText("Show sample data").click();
  await page.getByText("Channel activity").waitFor();
  const all = routes.concat(
    "features pricing about contact help terms privacy cookies verify-email forgot-password reset-password".split(
      " "
    )
  );
  for (const route of all) {
    await page.goto("/" + route);
    await page.locator("h1").first().waitFor();
    if (routes.includes(route))
      await page.waitForSelector("main[data-ready=true]");
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 920 });
      await page.evaluate(() => document.fonts.ready);
      if (
        process.env.SHOTS &&
        [
          "dashboard",
          "scripts",
          "ideas",
          "pricing",
          "videos",
          "channel",
          "settings",
          "calendar",
          "publishing",
        ].includes(route)
      )
        await page.screenshot({ path: "../.local/" + route + width + ".png" });
      const actual = await page.evaluate(
        () => document.documentElement.scrollWidth
      );
      if (actual > width)
        errors.push(route + " overflow: " + actual + " at " + width);
    }
  }
  await page.goto("/ideas");
  await page.waitForSelector("main[data-ready=true]");
  await page.getByText("Write script").first().click();
  await page.waitForFunction(() =>
    document.querySelector("textarea")?.value.startsWith("HOOK")
  );
  await page.getByLabel("Script", { exact: true }).fill("A test script");
  await page.getByText("Save version").click();
  await page.getByText("Design thumbnail").click();
  await page.getByLabel("Headline").fill("TEST COVER");
  const dl = page.waitForEvent("download");
  await page.getByText("Export PNG").click();
  assert.equal((await dl).suggestedFilename(), "thumbnail.png");
  await page.getByText("Preview footage").click();
  await page.getByText("Review publishing").click();
  assert.ok(await page.getByLabel("Title", { exact: true }).inputValue());
  await page.getByLabel("I reviewed this draft").check();
  await page.getByText("Approve preview").click();
  await page.getByText("Approved locally").waitFor();
  await page.goto("/scripts");
  await page.getByText("Version 1").waitFor();
  assert.equal(
    await page.getByLabel("Script", { exact: true }).inputValue(),
    "A test script"
  );
  assert.deepEqual(errors, []);
});
