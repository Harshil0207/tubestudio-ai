import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { createApp } from "../dist/main.js";
import { Database } from "../dist/auth.js";
import { Studio } from "../dist/studio.js";
import { seal } from "../dist/youtube/google.js";
test("Studio tenant boundaries, drafts, schedule, AI and public research", async (t) => {
  Object.assign(process.env, {
    NODE_ENV: "test",
    YOUTUBE_TOKEN_KEY: randomBytes(32).toString("hex"),
    GOOGLE_CLIENT_ID: "test",
    GOOGLE_CLIENT_SECRET: "secret",
    AI_KEY_ENCRYPTION_SECRET: randomBytes(32).toString("hex"),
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
  const { id: userId } = await db.user.findUnique({
    where: { email: emails[0] },
  });
  const { id } = await db.youTubeChannel.create({
    data: {
      userId,
      title: "Example",
      channelId: randomUUID(),
      analytics: false,
      token: "test",
      status: "ready",
      snapshot: { videos: [] },
    },
  });
  const root = "studio/" + id;
  assert.equal((await req(root, b)).status, 404);
  const local = { format: "Short", topic: "Illustration" };
  const generated = await req(root + "/ideas", a, local);
  assert.equal(generated.status, 201);
  const ideas = await generated.json();
  assert.equal(ideas.length, 3);
  const p = ideas[0],
    url = root + "/projects/" + p.id;
  assert.ok(p.brief.score <= 100);
  const repeated = await (await req(root + "/ideas", a, local)).json();
  assert.ok(repeated.every((r) => !ideas.some((i) => i.title === r.title)));
  assert.equal(
    (await req(url, b, { revision: 0, title: "Hijack" }, "PATCH")).status,
    404
  );
  assert.equal(
    (await req(url, a, { revision: 0, planned: "2026-02-31" }, "PATCH")).status,
    400
  );
  assert.equal(
    (
      await req(
        url,
        a,
        {
          revision: 0,
          planned: "2027-01-13",
          stage: "Approved",
          favourite: true,
        },
        "PATCH"
      )
    ).status,
    200
  );
  assert.equal(
    (await req(url, a, { revision: 0, stage: "Rejected" }, "PATCH")).status,
    409
  );
  const script = await (
    await req(url + "/script", a, { duration: 30, revision: 1 })
  ).json();
  assert.match(script.script, /HOOK/);
  for (const revision of [1, 2])
    assert.equal(
      (
        await req(
          url,
          a,
          { revision, script: script.script + revision },
          "PATCH"
        )
      ).status,
      200
    );
  assert.equal((await (await req(url + "/versions", a)).json()).length, 2);
  const data = await (await req(root, a)).json();
  assert.equal(data.projects.find((v) => v.id === p.id).planned, "2027-01-13");
  const provider = "openai",
    model = "test";
  await req(
    "intelligence/provider",
    a,
    { key: randomUUID(), provider, model },
    "PUT"
  );
  const ai = {
    provider,
    model,
    confirmed: true,
    fingerprint: data.fingerprint,
  };
  const engine = app.get(Studio);
  const invoke = engine.invoke;
  engine.invoke = async (job) =>
    job.task === "ideas"
      ? {
          ideas: [
            {
              title: "New topic",
              hook: "How?",
              effort: "Medium",
              points: ["Illustration tips"],
            },
          ],
        }
      : { script: "Generated draft" };
  assert.equal((await req(root + "/ideas", a, { ...local, ai })).status, 201);
  assert.equal(
    (
      await (
        await req(url + "/script", a, { duration: 60, ai, revision: 3 })
      ).json()
    ).script,
    "Generated draft"
  );
  engine.invoke = invoke;
  const { channelId } = await db.youTubeChannel.findUnique({ where: { id } });
  await db.youTubeChannel.update({
    where: { id },
    data: { token: seal("refresh", userId + ":" + channelId) },
  });
  const externalId = "UC" + "x".repeat(22);
  globalThis.fetch = async (address) => {
    const path = new URL(address).pathname.split("/").pop();
    const query = {
      token: { access_token: "a" },
      channels: {
        items: [
          {
            id: externalId,
            snippet: { title: "Example" },
            contentDetails: { relatedPlaylists: { uploads: "pl" } },
          },
        ],
      },
      playlistItems: { items: [{ contentDetails: { videoId: "v" } }] },
      videos: {
        items: ["public", "private", "unlisted", "public"].map(
          (privacyStatus, i) => ({
            id: "v" + i,
            snippet: {
              title: "Drawing " + i,
              publishedAt: "2026-12-01",
              channelId: externalId,
            },
            status: { privacyStatus },
          })
        ),
      },
    };
    return Response.json(query[path]);
  };
  const report = await (
    await req(root + "/competitors", a, { handle: "@creator" })
  ).json();
  assert.equal(report.clips.length, 2);
  assert.equal(report.terms[0].term, "drawing");
  const [rival] = (await (await req(root, a)).json()).competitors;
  assert.equal(
    (await req(root + "/competitors/" + rival.id, b, undefined, "DELETE"))
      .status,
    404
  );
  assert.equal(
    (await req(root + "/competitors/" + rival.id, a, undefined, "DELETE"))
      .status,
    200
  );
  assert.equal((await req(url, b, { revision: 3 }, "DELETE")).status, 404);
  assert.equal((await req(url, a, { revision: 2 }, "DELETE")).status, 409);
  assert.equal((await req(url, a, { revision: 3 }, "DELETE")).status, 200);
  assert.equal(await db.scriptVersion.count({ where: { projectId: p.id } }), 0);
});
