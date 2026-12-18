import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createApp } from "../dist/main.js";
import { Database } from "../dist/auth.js";

test("account ownership, rotation, sign-in and revocation", async (t) => {
  const app = await createApp();
  await app.listen(0, "127.0.0.1");
  const db = app.get(Database);
  const origin = process.env.WEB_ORIGIN || "http://localhost:3000";
  const account = {
    email: randomUUID() + "@example.com",
    name: "First",
    password: randomUUID(),
  };
  const second = { ...account, email: randomUUID() + "@example.com" };
  t.after(async () => {
    await db.user.deleteMany({
      where: { email: { in: [account.email, second.email] } },
    });
    await app.close();
  });
  const url = (await app.getUrl()) + "/api/v1/auth/";
  const request = (
    path,
    cookie = "",
    body,
    method = body ? "POST" : "GET",
    source = origin
  ) =>
    fetch(url + path, {
      method,
      headers: { origin: source, cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const cookies = (res) =>
    res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
  assert.equal((await request("me")).status, 401);
  assert.equal(
    (await request("register", "", account, "POST", "https://invalid.example"))
      .status,
    403
  );
  assert.equal((await request("register", "", {})).status, 400);
  const first = await request("register", "", account);
  assert.equal(first.status, 201);
  assert.ok(!("passwordHash" in (await first.json())));
  const c = cookies(first);
  const other = cookies(await request("register", "", second));
  const patch = {
    name: "Edited",
    niche: "AI",
    language: "Hindi",
    audience: "Students",
  };
  assert.equal((await request("me", c, patch, "PATCH")).status, 200);
  assert.equal((await (await request("me", other)).json()).name, "First");
  const next = cookies(await request("refresh", c, {}));
  assert.equal((await request("refresh", c, {})).status, 401);
  assert.equal((await request("me", c)).status, 401);
  await request("logout", next, {});
  assert.equal((await request("me", next)).status, 401);
  assert.equal((await request("refresh", next, {})).status, 401);
  assert.equal(
    (await (await request("login", "", account)).json()).name,
    "Edited"
  );
});
