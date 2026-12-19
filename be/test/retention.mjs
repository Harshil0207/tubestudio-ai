import test from "node:test";
import assert from "node:assert/strict";
import { videoRetention } from "../dist/youtube/google.js";

test("queries YouTube retention using the authorized channel and selected video", async (t) => {
  const fetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetch; });
  const range = { startDate: "2026-11-01", endDate: "2026-11-28" };
  let rows = [[0.01, 1.2], [1, 0.4]];
  globalThis.fetch = async (url, options) => {
    const request = new URL(url);
    assert.equal(request.origin, "https://youtubeanalytics.googleapis.com");
    assert.deepEqual(Object.fromEntries(request.searchParams), {
      ...range, ids: "channel==owner", filters: "video==clip",
      dimensions: "elapsedVideoTimeRatio", metrics: "audienceWatchRatio",
      sort: "elapsedVideoTimeRatio",
    });
    assert.equal(options.headers.Authorization, "Bearer access");
    return Response.json({ rows });
  };
  assert.deepEqual(await videoRetention("access", "owner", "clip", range), [
    { position: 0.01, watchRatio: 1.2 },
    { position: 1, watchRatio: 0.4 },
  ]);
  rows = undefined;
  assert.deepEqual(await videoRetention("access", "owner", "clip", range), []);
  rows = [[1.5, 0.4]];
  await assert.rejects(videoRetention("access", "owner", "clip", range));
});
