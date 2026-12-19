import * as vault from "../vault";

import { z } from "zod";
export const read = "https://www.googleapis.com/auth/youtube.readonly",
  reports = "https://www.googleapis.com/auth/yt-analytics.readonly";
export const callback = () =>
  (process.env.WEB_ORIGIN || "http://localhost:3000") +
  "/api/v1/youtube/callback";
export function configured() {
  return !!(
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET &&
    /^[a-f0-9]{64}$/i.test(process.env.YOUTUBE_TOKEN_KEY || "")
  );
}
const key = () => Buffer.from(process.env.YOUTUBE_TOKEN_KEY!, "hex");
export const seal = (v: string, o: string) => vault.seal(v, o, key());
export const open = (v: string, o: string) => vault.open(v, o, key());
async function request(url: string, init: RequestInit) {
  const r = await fetch(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  const json = await r.json();
  if (!r.ok)
    throw Error(
      json.error === "invalid_grant" || r.status === 401
        ? "reconnect"
        : r.status === 403
        ? "denied"
        : "retry"
    );
  return json as unknown;
}
export async function exchange(params: Record<string, string>) {
  return z
    .object({
      access_token: z.string().min(1),
      refresh_token: z.string().optional(),
      scope: z.string().optional(),
    })
    .parse(
      await request("https://oauth2.googleapis.com/token", {
        method: "POST",
        body: new URLSearchParams({
          ...params,
          client_id: process.env.GOOGLE_CLIENT_ID!,
          client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        }),
      })
    );
}
const item = z.object({
  id: z.string().min(1),
  snippet: z.object({ title: z.string(), publishedAt: z.string().optional() }),
  statistics: z
    .object({
      viewCount: z.string().optional(),
      subscriberCount: z.string().optional(),
      hiddenSubscriberCount: z.boolean().optional(),
      videoCount: z.string().optional(),
      likeCount: z.string().optional(),
      commentCount: z.string().optional(),
    })
    .optional(),
  contentDetails: z
    .object({
      relatedPlaylists: z.object({ uploads: z.string() }).optional(),
      duration: z.string().optional(),
    })
    .optional(),
});
export function get(
  access: string,
  path: string,
  params: Record<string, string>
) {
  return request(
    (path === "reports"
      ? "https://youtubeanalytics.googleapis.com/v2/"
      : "https://www.googleapis.com/youtube/v3/") +
      path +
      "?" +
      new URLSearchParams(params),
    { headers: { Authorization: "Bearer " + access } }
  );
}
export async function videoRetention(
  access: string,
  channelId: string,
  videoId: string,
  dates: { startDate: string; endDate: string }
) {
  const result = await get(access, "reports", {
    ...dates,
    ids: "channel==" + channelId,
    filters: "video==" + videoId,
    dimensions: "elapsedVideoTimeRatio",
    metrics: "audienceWatchRatio",
    sort: "elapsedVideoTimeRatio",
  });
  return z.object({
    rows: z.array(z.tuple([z.number().min(0).max(1), z.number().nonnegative()])).default([]),
  }).parse(result).rows.map(([position, watchRatio]) => ({ position, watchRatio }));
}
export async function channels(access: string) {
  return z.object({ items: z.array(item).default([]) }).parse(
    await get(access, "channels", {
      mine: "true",
      part: "snippet,statistics,contentDetails",
      maxResults: "50",
    })
  ).items;
}
async function analytics(access: string, id: string) {
  const day = (n: number) =>
    new Date(Date.now() - 86400000 * n).toISOString().slice(0, 10);
  const range = { startDate: day(28), endDate: day(1) };
  const result = z
    .object({
      columnHeaders: z.array(z.object({ name: z.string() })),
      rows: z.array(z.array(z.number())).optional(),
    })
    .parse(
      await get(access, "reports", {
        ...range,
        ids: "channel==" + id,
        metrics:
          "views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost",
      })
    );
  return result.rows?.length
    ? {
        ...range,
        metrics: Object.fromEntries(
          result.columnHeaders.map(({ name }, i) => [
            name,
            result.rows![0][i] ?? null,
          ])
        ),
      }
    : null;
}
export async function snapshot(access: string, id: string, include: boolean) {
  const channel = (await channels(access)).find((c) => c.id === id);
  if (!channel) throw Error("reconnect");
  const playlistId = channel.contentDetails?.relatedPlaylists?.uploads;
  if (!playlistId) throw Error("missing playlist");
  const ids = z
    .object({
      items: z
        .array(z.object({ contentDetails: z.object({ videoId: z.string() }) }))
        .default([]),
    })
    .parse(
      await get(access, "playlistItems", {
        playlistId,
        part: "contentDetails",
        maxResults: "50",
      })
    )
    .items.map((i) => i.contentDetails.videoId);
  const videos = ids.length
    ? z.object({ items: z.array(item).default([]) }).parse(
        await get(access, "videos", {
          id: ids.join(","),
          part: "snippet,statistics,contentDetails",
        })
      ).items
    : [];
  const stats = channel.statistics;
  return {
    title: channel.snippet.title,
    views: stats?.viewCount ?? null,
    subscribers: stats?.hiddenSubscriberCount
      ? null
      : stats?.subscriberCount ?? null,
    uploads: stats?.videoCount ?? null,
    videos,
    report: include ? await analytics(access, id).catch(() => null) : null,
  };
}
