import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { createApp, validateProduction } from "../dist/main.js";
import { Database } from "../dist/auth.js";
import { MediaWorker, executable } from "../dist/media-worker.js";
import { seal } from "../dist/youtube/google.js";
test("Media ownership, range, approval, upload recovery and feedback", async (t) => {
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
  const root = "media/" + id;
  assert.throws(() => validateProduction({ NODE_ENV: "production" }));
  const start = await req("youtube/connect", a, {
    analytics: true,
    upload: true,
  });
  const authURL = new URL((await start.json()).url);
  assert.match(authURL.searchParams.get("scope"), /youtube\.upload/);
  const { channelId } = await db.youTubeChannel.findUnique({ where: { id } });
  assert.equal((await req("health")).status, 200);
  assert.equal((await req(root, b)).status, 404);
  if (process.env.TEST_FFMPEG === "1") {
    const { execFileSync, spawn } = await import("node:child_process");
    const video = execFileSync(executable(), [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=320x180:r=10",
      "-t",
      "2",
      "-an",
      "-c:v",
      "libx264",
      "-movflags",
      "frag_keyframe+empty_moov",
      "-f",
      "mp4",
      "pipe:1",
    ]);
    const original = await db.studioAsset.create({
      data: {
        ownerId: id,
        name: "clip.mp4",
        mime: "video/mp4",
        project: "",
        size: video.length,
        received: video.length,
        status: "ready",
        parts: { create: { offset: 0, data: video } },
      },
    });
    const render = await (
      await req(root + "/" + original.id + "/render", a, {
        start: 0,
        length: 1,
        mute: true,
        vertical: true,
      })
    ).json();
    assert.ok(render.id);
    await app.get(MediaWorker).tick(render.id);
    const output = await db.studioAsset.findUnique({
      where: { id: render.id },
      include: { parts: { orderBy: { offset: "asc" } } },
    });
    assert.equal(output.status, "ready");
    assert.equal(output.options.progress, 100);
    const buffer = Buffer.concat(output.parts.map((p) => p.data));
    assert.equal(output.size, buffer.length);
    execFileSync(
      executable(),
      ["-nostdin", "-v", "error", "-xerror", "-i", "pipe:0", "-f", "null", "-"],
      { input: buffer }
    );
    const probe = await new Promise((resolve) => {
      const proc = spawn(executable(), [
        "-hide_banner",
        "-i",
        "pipe:0",
        "-f",
        "null",
        "-",
      ]);
      let out = "";
      proc.stderr.on("data", (d) => (out += d));
      proc.on("close", () => resolve(out));
      proc.stdin.end(buffer);
    });
    assert.match(probe, /720x1280/);
    assert.doesNotMatch(probe, /Audio:/);
  }
  const init = await req(root, a, {
    name: "fixture.mp4",
    mime: "video/mp4",
    size: 32,
    project: "",
  });
  const asset = await init.json();
  const path = root + "/" + asset.id;
  const chunk = (bytes, cookie = a) =>
    http(base + path + "/parts/0", {
      method: "PUT",
      headers: {
        cookie,
        origin: process.env.WEB_ORIGIN || "http://localhost:3000",
        "content-type": "application/octet-stream",
      },
      body: bytes,
    });
  const bytes = Buffer.alloc(32);
  assert.equal((await chunk(bytes)).status, 400);
  bytes.write("ftyp", 4);
  assert.equal((await chunk(bytes, b)).status, 404);
  assert.equal((await chunk(bytes)).status, 200);
  assert.equal((await chunk(bytes)).status, 409);
  const range = await http(base + path + "/file", {
    headers: { cookie: a, range: "bytes=4-7" },
  });
  assert.equal(range.status, 206);
  assert.equal(await range.text(), "ftyp");
  const input = {
    channelId,
    assetId: asset.id,
    approved: true,
    details: {
      title: "Test",
      description: "",
      children: false,
      synthetic: false,
      privacy: "private",
      publishAt: null,
      cover: null,
    },
  };
  assert.equal((await req(path + "/approve", a, input)).status, 400);
  await db.youTubeChannel.update({
    where: { id },
    data: {
      upload: true,
      analytics: true,
      token: seal("mock", userId + ":" + channelId),
    },
  });
  assert.equal(
    (await req(path + "/approve", a, { ...input, approved: false })).status,
    400
  );
  assert.equal((await req(path + "/approve", b, input)).status, 404);
  assert.equal(await db.publication.count({ where: { assetId: asset.id } }), 0);
  const first = await (await req(path + "/approve", a, input)).json();
  const second = await (await req(path + "/approve", a, input)).json();
  assert.ok(first.id);
  assert.equal(first.id, second.id);
  let requests = 0;
  globalThis.fetch = async (url, options) => {
    const u = new URL(url);
    if (u.pathname.endsWith("/token"))
      return Response.json({ access_token: "fixture" });
    if (u.pathname.endsWith("/channels"))
      return Response.json({
        items: [{ id: channelId, snippet: { title: "Owner" } }],
      });
    if (u.pathname === "/upload/youtube/v3/videos")
      return new Response(null, {
        headers: { location: "https://www.googleapis.com/fixture" },
      });
    if (u.pathname === "/fixture") {
      requests++;
      if (requests === 1)
        return new Response(null, {
          status: 308,
          headers: { range: "bytes=0-15" },
        });
      if (requests === 2) {
        assert.equal(options.headers["Content-Range"], "bytes */32");
        return new Response(null, {
          status: 308,
          headers: { range: "bytes=0-15" },
        });
      }
      assert.equal(options.headers["Content-Range"], "bytes 16-31/32");
      return Response.json({
        id: "video",
        status: { privacyStatus: "private" },
      });
    }
    if (u.pathname.endsWith("/videos"))
      return Response.json({
        items: [
          {
            snippet: { title: "Test", publishedAt: "2026-12-01", channelId },
            statistics: { viewCount: "11" },
            status: { uploadStatus: "processed", privacyStatus: "private" },
          },
        ],
      });
    if (u.pathname.endsWith("/reports"))
      return Response.json({ rows: [[10, 20, 120, 1]] });
    throw Error("Unexpected call");
  };
  const simulated = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json({
      access_token: "fixture",
      scope: "https://www.googleapis.com/auth/youtube.readonly",
    });
  assert.equal((await req(root + "/verify", a, {})).status, 400);
  globalThis.fetch = async (url) =>
    url.endsWith("/channels") || url.includes("/channels?")
      ? Response.json({ items: [{ id: "wrong", snippet: { title: "Wrong" } }] })
      : simulated(url);
  assert.equal((await req(root + "/verify", a, {})).status, 400);
  globalThis.fetch = simulated;
  const dest = await (await req(root + "/verify", a, {})).json();
  assert.equal(dest.channelId, channelId);
  assert.equal(dest.access_token, undefined);
  assert.equal(requests, 0);
  assert.equal((await req(root + "/verify", b, {})).status, 404);
  assert.equal(
    (
      await req(path + "/approve", a, {
        ...input,
        details: { ...input.details, title: "Changed" },
      })
    ).status,
    409
  );
  const worker = app.get(MediaWorker);
  await worker.tick(asset.id);
  const pending = (await (await req(root, a)).json()).assets.find(
    (v) => v.id === asset.id
  ).publication;
  assert.equal(pending.sent, 16);
  assert.equal(pending.session, undefined);
  await worker.tick(asset.id);
  await worker.tick(asset.id);
  assert.equal(requests, 3);
  assert.equal(
    (await db.publication.findUnique({ where: { id: first.id } })).videoId,
    "video"
  );
  const result = await (await req(path + "/feedback", a)).json();
  assert.equal(result.report.minutes, 20);
  assert.equal((await req(path + "/feedback", b)).status, 404);
});
