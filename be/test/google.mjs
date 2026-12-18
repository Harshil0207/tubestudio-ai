import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { createApp } from "../dist/main.js";
import { Database } from "../dist/auth.js";

test("Google sign-up, returning login, state, cancellation and email collision", async (t) => {
  const app = await createApp();
  await app.listen(0, "127.0.0.1");
  const db = app.get(Database),
    base = (await app.getUrl()) + "/api/v1/auth/";
  const origin = process.env.WEB_ORIGIN || "http://localhost:3000";
  const address = randomUUID() + "@example.com",
    subject = randomUUID();
  const http = globalThis.fetch;
  const request = (body) =>
    http(base + "google", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  t.after(async () => {
    globalThis.fetch = http;
    await db.user.deleteMany({ where: { email: address } });
    await app.close();
  });
  delete process.env.GOOGLE_CLIENT_ID;
  assert.equal((await request({})).status, 503);
  process.env.GOOGLE_CLIENT_ID = "test-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  const cookies = (res) =>
    res.headers
      .getSetCookie()
      .map((v) => v.split(";")[0])
      .join("; ");
  const start = async (register = false) => {
    const r = await request({ register });
    assert.equal(r.status, 201);
    const payload = await r.json();
    const url = new URL(payload.url);
    assert.equal(url.origin, "https://accounts.google.com");
    assert.equal(url.searchParams.get("scope"), "openid email profile");
    assert.equal(
      url.searchParams.get("redirect_uri"),
      origin + "/api/v1/auth/google/callback"
    );
    assert.ok(!payload.url.includes("test-secret"));
    const cookie = cookies(r);
    assert.match(r.headers.get("set-cookie"), /HttpOnly/);
    return {
      cookie,
      state: url.searchParams.get("state"),
      challenge: url.searchParams.get("code_challenge"),
    };
  };
  const callback = (flow, query = "code=demo") =>
    http(base + "google/callback?" + query + "&state=" + flow.state, {
      redirect: "manual",
      headers: { cookie: flow.cookie },
    });
  let flow = await start(true);
  assert.equal(
    (await callback(flow, "error=access_denied")).headers.get("location"),
    "/register?google=cancelled"
  );
  assert.equal(
    (await callback({ ...flow, state: "mismatch" })).headers.get("location"),
    "/login?google=expired"
  );
  let profile = {
    sub: subject,
    email: address,
    email_verified: true,
    name: "Creator",
  };
  globalThis.fetch = async (url, options) => {
    if (url === "https://oauth2.googleapis.com/token") {
      const verifier = options.body.get("code_verifier");
      assert.equal(
        createHash("sha256").update(verifier).digest("base64url"),
        flow.challenge
      );
      assert.equal(options.body.get("client_secret"), "test-secret");
      return Response.json({ access_token: "google-test-token" });
    }
    assert.equal(url, "https://openidconnect.googleapis.com/v1/userinfo");
    assert.equal(options.headers.Authorization, "Bearer google-test-token");
    return Response.json(profile);
  };
  flow = await start(true);
  const registered = await callback(flow);
  assert.equal(registered.status, 303);
  assert.equal(registered.headers.get("location"), "/onboarding");
  assert.ok(!cookies(registered).includes("google-test-token"));
  const me = async (r) =>
    http(base + "me", { headers: { cookie: cookies(r) } }).then((resp) =>
      resp.json()
    );
  const user = await me(registered);
  assert.equal(user.email, address);
  assert.equal(
    (
      await http(base + "login", {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ email: address, password: randomUUID() }),
      })
    ).status,
    401
  );
  flow = await start();
  const login = await callback(flow);
  assert.equal(login.headers.get("location"), "/dashboard");
  assert.equal((await me(login)).id, user.id);
  profile.email_verified = false;
  flow = await start();
  assert.equal(
    (await callback(flow)).headers.get("location"),
    "/login?google=failed"
  );
  await db.user.update({
    where: { id: user.id },
    data: { googleSubject: null, passwordHash: "local-only" },
  });
  profile.email_verified = true;
  flow = await start();
  const conflict = await callback(flow);
  assert.equal(conflict.headers.get("location"), "/login?google=existing");
  assert.ok(!cookies(conflict).includes("ts_access"));
});
