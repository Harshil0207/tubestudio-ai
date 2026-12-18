import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { createApp } from "../dist/main.js";
import { Database } from "../dist/auth.js";
import { Intelligence } from "../dist/intelligence.js";
test("DNA evidence, owner isolation, provider rotation and explicit generation", async (t) => {
  Object.assign(process.env, {
    NODE_ENV: "test",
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
  const path = "intelligence/" + id + "/dna",
    config = "intelligence/provider",
    analyse = "intelligence/" + id + "/analyse";
  assert.equal((await req(path, b)).status, 404);
  assert.equal((await req(config)).status, 401);
  const empty = await (await req(path, a)).json();
  assert.deepEqual(empty.evidence, {
    terms: [],
    formats: [],
    medianSeconds: null,
  });
  const preferences = {
    ...empty.preferences,
    niche: "Design",
    audience: "Students",
  };
  assert.equal((await req(path, b, preferences, "PUT")).status, 404);
  assert.equal((await req(path, a, preferences, "PUT")).status, 200);
  await db.youTubeChannel.update({
    where: { id },
    data: {
      snapshot: {
        videos: ["Design tutorial", "Design review"].map((title, i) => ({
          id: String(i),
          snippet: { title },
          contentDetails: { duration: "PT2M" },
        })),
      },
    },
  });
  const dna = await (await req(path, a)).json();
  assert.equal(dna.preferences.niche, "Design");
  assert.equal(dna.evidence.medianSeconds, 120);
  assert.deepEqual(dna.evidence.terms, [{ label: "design", ids: ["0", "1"] }]);
  assert.equal((await req(analyse, a, {})).status, 400);
  let key;
  for (const provider of ["openai", "gemini", "claude"]) {
    key = randomUUID();
    const result = await (
      await req(config, a, { key, provider, model: "example" }, "PUT")
    ).json();
    assert.deepEqual(result, { provider: { provider, model: "example" } });
    assert.ok(
      !(
        await db.aiCredential.findUnique({ where: { userId } })
      ).encryptedKey.includes(key)
    );
  }
  assert.deepEqual(await (await req(config, b)).json(), { provider: null });
  assert.equal((await req(analyse, a, {})).status, 409);
  let observed;
  app.get(Intelligence).generate = async (data) => {
    observed = data;
    return {
      positioning: "Focus",
      experiment: "Test",
      measure: "Feedback",
      insight: { theme: "Design", gap: "What next?", sources: [1] },
    };
  };
  const body = {
    provider: "claude",
    model: "example",
    fingerprint: dna.fingerprint,
    confirmed: true,
  };
  const generate = app.get(Intelligence).generate;
  app.get(Intelligence).generate = async (data) => ({
    ...(await generate(data)),
    insight: { theme: "Invalid", gap: "Bad reference", sources: [3] },
  });
  assert.equal((await req(analyse, a, body)).status, 400);
  app.get(Intelligence).generate = generate;
  const result = await req(analyse, a, body);
  assert.equal(result.status, 201);
  assert.equal(observed.key, key);
  assert.deepEqual(
    (await (await req(path, a)).json()).analysis.insight.sources,
    [1]
  );
  assert.deepEqual(Object.keys(observed.context), ["preferences", "titles"]);
  assert.equal(
    (await (await req(path, a)).json()).analysis.result.measure,
    "Feedback"
  );
  await req(config, a, undefined, "DELETE");
  assert.equal(await db.aiCredential.count({ where: { userId } }), 0);
  await req(path, a, { ...preferences, tone: "Warm" }, "PUT");
  assert.equal((await (await req(path, a)).json()).analysis, null);
});
