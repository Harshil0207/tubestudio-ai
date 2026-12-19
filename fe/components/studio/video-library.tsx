"use client";

import { useEffect, useState } from "react";
import { api } from "../api";
import { Action, Card, Chip, Go, Grid, ListRow, Pill, Spread, Stack } from "./system";
import { useChannel } from "./youtube";

export function VideoLibrary() {
  const { channel } = useChannel();
  const [search, setSearch] = useState("");
  const videos = channel?.snapshot?.videos ?? [];
  const filtered = videos.filter((video) => video.snippet.title.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <Card>
      <Stack>
        <Spread><h2>Channel content</h2><Go href="/video-studio">Upload a video</Go></Spread>
        <label>Find a video <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        {!filtered.length && <p>{videos.length ? "No matching videos." : "Sync your channel to load recent uploads."}</p>}
        {filtered.map(({ id, snippet, statistics }) => (
          <ListRow key={id}>
            <div><Action href={"/videos/" + encodeURIComponent(id)}>{snippet.title}</Action>
              <p>{snippet.publishedAt?.slice(0, 10)} {statistics?.viewCount !== undefined && " · " + statistics.viewCount + " views"}</p>
            </div>
            <Action href={"/videos/" + encodeURIComponent(id)}>Open video</Action>
          </ListRow>
        ))}
      </Stack>
    </Card>
  );
}

const sections = ["details", "insights", "editor", "comments"] as const;
type Section = typeof sections[number];
type VideoReport = {
  video: {
    snippet: { title: string; description: string; publishedAt: string; tags?: string[] };
    status: { privacyStatus: string; uploadStatus?: string; madeForKids?: boolean; containsSyntheticMedia?: boolean };
    contentDetails: { duration: string; caption: string };
    statistics?: Record<string, string>;
  };
  analytics: boolean;
  dates: { startDate: string; endDate: string };
  retention: { position: number; watchRatio: number }[];
  comments: { id: string; authorDisplayName: string; textDisplay: string; publishedAt: string }[] | null;
};

async function fetchVideo(path: string, signal: AbortSignal) {
  const request = () => fetch("/api/v1/studio/" + path, { signal, cache: "no-store" });
  let response = await request();
  if (response.status === 401 && !signal.aborted) {
    await api("me");
    response = await request();
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw Error(error?.message || "Could not load this video.");
  }
  return response.json() as Promise<VideoReport>;
}

export function VideoWorkspace({ videoId }: { videoId: string }) {
  const { channel, error } = useChannel();
  const owner = channel?.id;
  const [section, select] = useState<Section>("details");
  const [revision, retry] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: VideoReport; error?: string }>();
  const query = section === "editor" ? "details" : section;
  const key = owner + ":" + videoId + ":" + query + ":" + revision;
  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    fetchVideo(owner + "/videos/" + encodeURIComponent(videoId) + "?section=" + query, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, error: error.message }); });
    return () => controller.abort();
  }, [key, owner, query, videoId]);
  const current = result?.key === key ? result : undefined;
  const data = current?.data;
  const studio = "https://studio.youtube.com/video/" + encodeURIComponent(videoId);
  return (
    <Stack>
      <Spread><Go href="/videos">Back to channel content</Go><Pill>{data?.video.status.privacyStatus ?? "YouTube video"}</Pill></Spread>
      <Card>
        <Stack>
          <h2>{data?.video.snippet.title || "Video workspace"}</h2>
          <Spread>{sections.map((tab) => <Chip key={tab} aria-pressed={section === tab} onClick={() => select(tab)}>{tab[0].toUpperCase() + tab.slice(1)}</Chip>)}</Spread>
          {(current?.error || error) && <p role="alert">{current?.error || error} <Chip onClick={() => retry(revision + 1)}>Retry</Chip></p>}
          {!data && !current?.error && !error && <p>Loading video from the selected channel… <Action href="/connect">Manage connection</Action></p>}
          {data && section === "details" && (
            <>
              <p>{data.video.snippet.description || "No description."}</p>
              <p>Published {data.video.snippet.publishedAt.slice(0, 10)} · {data.video.contentDetails.duration}</p>
              <p>{data.video.status.madeForKids === undefined ? "Audience unavailable" : data.video.status.madeForKids ? "Made for kids" : "General audience"} · {data.video.contentDetails.caption === "true" ? "Captions available" : "No captions listed"}</p>
              {data.video.snippet.tags?.length ? <p>Tags: {data.video.snippet.tags.join(", ")}</p> : null}
              <Spread>
                <a href={"https://www.youtube.com/watch?v=" + encodeURIComponent(videoId)} target="_blank" rel="noreferrer">Watch on YouTube</a>
                <a href={studio + "/edit"} target="_blank" rel="noreferrer">Edit metadata, thumbnail, or visibility in YouTube Studio</a>
              </Spread>
            </>
          )}
          {data && section === "insights" && (
            <>
              <Grid>{["viewCount", "likeCount", "commentCount"].map((metric, i) => <Card key={metric}><small>{["Lifetime views", "Lifetime likes", "Lifetime comments"][i]}</small><h3>{data.video.statistics?.[metric] ?? "Unavailable"}</h3></Card>)}</Grid>
              <h3>Audience retention</h3>
              {data.retention.length ? (
                <details><summary>{data.dates.startDate} – {data.dates.endDate}</summary>
                  {data.retention.map(({ position, watchRatio }) => <ListRow key={position}><span>{Math.round(position * 100)}% of video</span><span>{(watchRatio * 100).toFixed(1)}% watch ratio</span></ListRow>)}
                </details>
              ) : data.analytics ? <p>No retention data returned for this period.</p> : <Go href="/connect">Grant Analytics permission</Go>}
            </>
          )}
          {data && section === "editor" && (
            <>
              <p>Trim or reframe a local source and render a new version in TubeStudio. To edit the video already on YouTube, open its YouTube Studio editor.</p>
              <Go href="/video-studio">Open TubeStudio editor</Go>
              <a href={studio + "/editor"} target="_blank" rel="noreferrer">Open published video editor</a>
            </>
          )}
          {data && section === "comments" && (
            <>
              {data.video.status.madeForKids ? <p>Comments are disabled for this made-for-kids video.</p>
                : data.comments === null ? <p>YouTube didn’t return a comment list for this video.</p>
                : !data.comments.length ? <p>No comments returned.</p>
                : data.comments.map((comment) => <ListRow key={comment.id}><div><strong>{comment.authorDisplayName}</strong><p>{comment.textDisplay}</p><small>{comment.publishedAt.slice(0, 10)}</small></div></ListRow>)}
              <a href={studio + "/comments/inbox"} target="_blank" rel="noreferrer">Manage comments in YouTube Studio</a>
            </>
          )}
        </Stack>
      </Card>
    </Stack>
  );
}
