import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { NotFoundException, UnauthorizedException } from "@nestjs/common";
import { createApp } from "../dist/main.js";
import { ChannelContext } from "../dist/intelligence.js";
import { Database } from "../dist/auth.js";
import { seal } from "../dist/youtube/google.js";

test("Discover uses connected YouTube access and returns public search matches", async (t) => {
  process.env.YOUTUBE_TOKEN_KEY = randomBytes(32).toString("hex");
  process.env.GOOGLE_CLIENT_ID = "test";
  process.env.GOOGLE_CLIENT_SECRET = "test";
  const app = await createApp();
  t.after(() => app.close());
  app.get(ChannelContext).load = async (cookie) => {
    if (!cookie) throw new UnauthorizedException();
    if (cookie !== "owner=yes") throw new NotFoundException();
    return { userId: "owner", row: { channelId: "channel" } };
  };
  app.get(Database).youTubeChannel.findFirst = async ({ where }) => {
    assert.equal(where.userId, "owner");
    return { token: seal("refresh", "owner:channel") };
  };
  await app.listen(0, "127.0.0.1");
  const http = globalThis.fetch;
  t.after(() => { globalThis.fetch = http; });
  const endpoint = (await app.getUrl()) + "/api/v1/studio/" + randomUUID() + "/discovery";
  const calls = [];
  const clip = (id, privacyStatus, statistics) => ({
    id, status: { privacyStatus }, statistics,
    snippet: {
      title: id, channelId: "channel", channelTitle: "Creator",
      publishedAt: "2026-12-10T00:00:00Z",
    },
  });
  globalThis.fetch = async (url, options) => {
    const target = new URL(url);
    const path = target.pathname.split("/").at(-1);
    calls.push(path);
    if (path === "token") {
      assert.equal(options.body.get("refresh_token"), "refresh");
      return Response.json({ access_token: "access" });
    }
    assert.equal(options.headers.Authorization, "Bearer access");
    if (path === "search") {
      assert.equal(target.searchParams.get("type"), "video");
      assert.equal(target.searchParams.get("regionCode"), "IN");
      assert.ok(Date.parse(target.searchParams.get("publishedAfter")) > 0);
      const topic = target.searchParams.get("q");
      if (topic === "unavailable")
        return Response.json({ error: {} }, { status: 403 });
      const ids = topic === "empty" ? [] : ["first", "hidden", "second", "first"];
      return Response.json({ items: ids.map((videoId) => ({ id: { videoId } })) });
    }
    assert.equal(path, "videos");
    assert.equal(target.searchParams.get("id"), "first,hidden,second");
    return Response.json({ items: [
      clip("second", "public"),
      clip("hidden", "private"),
      clip("first", "public", { viewCount: "0" }),
    ] });
  };
  const request = (query, cookie = "owner=yes") =>
    http(endpoint + "?" + query, { headers: { cookie } });
  assert.equal((await request("topic=cars", "")).status, 401);
  assert.equal((await request("topic=cars", "other=yes")).status, 404);
  assert.equal((await request("topic=cars&region=123")).status, 400);
  assert.deepEqual(calls, []);
  const response = await request("topic=toy+cars&region=IN");
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.topic, "toy cars");
  assert.equal(result.region, "IN");
  assert.deepEqual(result.videos.map(({ id, views }) => [id, views]), [
    ["first", "0"], ["second", null],
  ]);
  assert.deepEqual(calls, ["token", "search", "videos"]);
  assert.deepEqual((await (await request("topic=empty&region=IN")).json()).videos, []);
  assert.deepEqual(calls.slice(3), ["token", "search"]);
  assert.equal((await request("topic=unavailable&region=IN")).status, 503);

  const videoId = "vd9ovc2krHg";
  let channelId = "channel";
  let madeForKids = false;
  let commentRequests = 0;
  globalThis.fetch = async (url) => {
    const target = new URL(url);
    switch (target.pathname.split("/").at(-1)) {
      case "token": return Response.json({ access_token: "access" });
      case "videos":
        return Response.json({ items: [{
          ...clip(videoId, "public"),
          snippet: { title: "Example", channelId, description: "Description", publishedAt: "2026-12-10" },
          status: { privacyStatus: "public", madeForKids },
          contentDetails: { duration: "PT5S", caption: "false" },
        }] });
      case "commentThreads":
        commentRequests++;
        assert.equal(target.searchParams.get("videoId"), videoId);
        return Response.json({ items: [] });
      default: throw Error("Unexpected YouTube request");
    }
  };
  const comments = () => http(endpoint.replace(/discovery$/, "videos/" + videoId) + "?section=comments", {
    headers: { cookie: "owner=yes" },
  });
  assert.deepEqual((await (await comments()).json()).comments, []);
  madeForKids = true;
  assert.equal((await (await comments()).json()).comments, null);
  channelId = "another-channel";
  assert.equal((await comments()).status, 404);
  assert.equal(commentRequests, 1);
});
