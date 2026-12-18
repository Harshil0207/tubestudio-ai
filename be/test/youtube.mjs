import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { createApp } from "../dist/main.js";
import { Database } from "../dist/auth.js";
import { Sync } from "../dist/youtube/module.js";
test("YouTube consent, account isolation, sync and revocation", async (t) => {
  Object.assign(process.env, {
    NODE_ENV: "test",
    GOOGLE_CLIENT_ID: "test",
    GOOGLE_CLIENT_SECRET: "secret",
    YOUTUBE_TOKEN_KEY: randomBytes(32).toString("hex"),
  });
  const app = await createApp();
  await app.listen(0, "127.0.0.1");
  const db = app.get(Database),
    http = globalThis.fetch,
    base = (await app.getUrl()) + "/api/v1/",
    emails = [];
  t.after(async () => {
    globalThis.fetch = http;
    await db.user.deleteMany({ where: { email: { in: emails } } });
    await app.close();
  });
  const req = (route, cookie = "", body, method = body ? "POST" : "GET") =>
    http(base + route, {
      method,
      redirect: "manual",
      headers: {
        cookie,
        origin: process.env.WEB_ORIGIN || "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
  const cookies = (r) =>
    r.headers
      .getSetCookie()
      .map((s) => s.split(";")[0])
      .join("; ");
  async function register() {
    const email = randomUUID() + "@example.com";
    emails.push(email);
    return cookies(
      await req("auth/register", "", {
        email,
        password: randomUUID(),
        name: "Test",
      })
    );
  }
  const a = await register(),
    b = await register();
  const start = await req("youtube/connect", a, { analytics: true });
  assert.equal(start.status, 201);
  const params = new URL((await start.json()).url).searchParams;
  assert.equal(params.get("code_challenge_method"), "S256");
  assert.doesNotMatch(params.get("scope"), /youtube\.upload/);
  const callback = (c) =>
    req(
      "youtube/callback?code=test&state=" + params.get("state"),
      c + "; " + cookies(start)
    );
  const refresh = randomUUID();
  globalThis.fetch = async (url) => {
    const endpoint = new URL(url).pathname.split("/").pop();
    const response = {
      token: {
        access_token: "access",
        refresh_token: refresh,
        scope: params.get("scope"),
      },
      channels: {
        items: [
          {
            id: "ch",
            snippet: { title: "Demo" },
            contentDetails: { relatedPlaylists: { uploads: "pl" } },
          },
        ],
      },
      playlistItems: { items: [{ contentDetails: { videoId: "vid" } }] },
      videos: { items: [{ id: "vid", snippet: { title: "Video" } }] },
      reports: { columnHeaders: [{ name: "views" }], rows: [[20]] },
      revoke: {},
    };
    assert.ok(endpoint in response);
    return Response.json(response[endpoint]);
  };
  assert.match((await callback(b)).headers.get("location"), /expired/);
  assert.match((await callback(a)).headers.get("location"), /connected/);
  assert.match((await callback(a)).headers.get("location"), /expired/);
  const list = async (cookie) =>
    (await (await req("youtube/channels", cookie)).json()).channels;
  assert.deepEqual(await list(b), []);
  const [first] = await list(a);
  assert.ok(!("token" in first));
  assert.notEqual(
    (await db.youTubeChannel.findUnique({ where: { id: first.id } })).token,
    refresh
  );
  await app.get(Sync).tick(first.id);
  const [row] = await list(a);
  assert.equal(row.status, "ready");
  assert.equal(row.snapshot.videos[0].id, "vid");
  assert.equal(row.snapshot.report.metrics.views, 20);
  const remove = (c) =>
    req("youtube/accounts/" + row.id, c, undefined, "DELETE");
  assert.equal((await remove(b)).status, 404);
  assert.equal((await (await remove(a)).json()).revoked, true);
  assert.deepEqual(await list(a), []);
});
