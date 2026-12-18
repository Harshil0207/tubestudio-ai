import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
test("Google button on both forms and fallback to email", async (t) => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    baseURL: process.env.TEST_ORIGIN || "http://localhost:3000",
  });
  let body;
  await page.route("**/api/v1/auth/google", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ status: 503, json: {} });
  });
  for (const register of [true, false]) {
    await page.setViewportSize({ width: register ? 390 : 1440, height: 940 });
    await page.goto(register ? "/register" : "/login");
    await page.getByRole("button", { name: "Continue with Google" }).click();
    await page.getByText(/not configured yet/).waitFor();
    assert.equal(body.register, register);
    assert.ok(await page.getByLabel("Email").isEnabled());
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      page.viewportSize().width
    );
  }
  await page.goto("/login?google=cancelled");
  await page.getByText(/was cancelled/).waitFor();
});
