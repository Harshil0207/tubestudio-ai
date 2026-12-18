"use client";
import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useState,
  useRef,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import { api } from "../api";
import { Row, Button } from "../ui";
import { Stack, Split, Card, Action, Go, Art, ListRow } from "./system";
import { useStudio } from "./model";
type Channel = {
  id: string;
  title: string;
  channelId: string;
  status: string;
  analytics: boolean;
  upload: boolean;
  syncedAt: string | null;
  snapshot: null | {
    views: string | null;
    subscribers: string | null;
    uploads: string | null;
    videos: {
      id: string;
      snippet: { title: string; publishedAt?: string };
      statistics?: { viewCount?: string };
    }[];
    report: null | {
      startDate: string;
      endDate: string;
      metrics: Record<string, number>;
    };
  };
};
type Result = { configured: boolean; callback: string; channels: Channel[] };
async function request<T>(
  path: string,
  body?: object,
  retry = true
): Promise<T> {
  const r = await fetch("/api/v1/youtube/" + path, {
    method: path.startsWith("accounts/") ? "DELETE" : body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (r.status === 401 && retry) {
    await api("me");
    return request(path, body, false);
  }
  if (!r.ok)
    throw Error("Channel request failed. Check your connection and try again.");
  return r.json();
}
function useConnection() {
  const [data, set] = useState<Result>(),
    [error, fail] = useState(""),
    [id, select] = useState("");
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const n = ++seq.current;
    try {
      const result = await request<Result>("channels");
      if (n === seq.current) {
        set(result);
        fail("");
      }
    } catch {
      if (n === seq.current) fail("Could not load YouTube channels.");
    }
  }, []);
  const pending = data?.channels.some((c) =>
    ["queued", "syncing"].includes(c.status)
  );
  useEffect(() => {
    const timer = setTimeout(reload, 0);
    const poll = setInterval(
      () => {
        if (!document.hidden) void reload();
      },
      pending ? 4000 : 120000
    );
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
    };
  }, [pending, reload]);
  return {
    data,
    error,
    channel: data?.channels.find((c) => c.id === id) || data?.channels[0],
    select,
    reload,
  };
}
const Context = createContext<ReturnType<typeof useConnection> | null>(null);
export function YouTubeProvider({ children }: { children: ReactNode }) {
  return (
    <Context.Provider value={useConnection()}>{children}</Context.Provider>
  );
}
export const useChannel = () => useContext(Context)!;
export function ChannelLabel() {
  const { channel, data, error } = useChannel();
  const { state } = useStudio();
  return (
    <>
      {channel?.title ||
        (error
          ? "YouTube unavailable"
          : !data
          ? "Checking YouTube…"
          : state.sample
          ? "Sample channel"
          : "YouTube disconnected")}
    </>
  );
}
const messages: Record<string, string> = {
  connected: "Channel connected. Sync starts automatically.",
  cancelled: "You cancelled access.",
  empty: "No YouTube channel found. Choose another account.",
  permission: "Allow read access and try again.",
  failed: "Connection failed. Check Google API settings and retry.",
  expired: "Connection expired. Start again.",
};
export function Connect() {
  const { data, channel, error, reload, select } = useChannel(),
    { state, update } = useStudio(),
    router = useRouter();
  const [analytics, toggle] = useState(false),
    [upload, allow] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, tell] = useState(() =>
      typeof window === "undefined"
        ? ""
        : Object.entries(messages).find(
            ([key]) =>
              key === new URLSearchParams(location.search).get("youtube")
          )?.[1] || ""
    );
  async function run(action: string) {
    if (
      action === "remove" &&
      !confirm(
        "Delete this connection, stored media, reports and local upload jobs? An upload already sent to YouTube cannot be recalled here. Revoking Google access can also disconnect other grants for this Google account."
      )
    )
      return;
    setBusy(true);
    tell("");
    try {
      if (action === "connect") {
        const { url } = await request<{ url: string }>("connect", {
          analytics,
          upload,
        });
        location.assign(url);
        return;
      }
      if (channel && action === "remove") {
        const result = await request<{ revoked: boolean }>(
          "accounts/" + channel.id
        );
        tell(
          result.revoked
            ? "Disconnected."
            : "Local data deleted. Check access in your Google Account."
        );
      }
      if (channel && action === "sync")
        await request("sync", { id: channel.id });
      await reload();
    } catch {
      tell("Request failed. Check the API server and retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Split>
      <Stack>
        <Art
          index={2}
          caption="YouTube permissions"
          title={channel?.title || "Connect your channel"}
        />
        <Card>
          <Stack>
            {notice && <p role="status">{notice}</p>}
            {error ? (
              <>
                <p role="alert">
                  {error} If you just updated TubeStudio, restart the backend.
                </p>
                <Button onClick={reload}>Retry loading channels</Button>
              </>
            ) : !data ? (
              <p>Checking connection…</p>
            ) : (
              <>
                {data.channels.map((c) => (
                  <Button key={c.id} onClick={() => select(c.id)}>
                    {c.id === channel?.id ? "✓ " : ""}
                    {c.title} · {c.status}
                  </Button>
                ))}
                {channel && (
                  <>
                    <p>
                      {channel.analytics
                        ? "Analytics authorized"
                        : "Channel access"}{" "}
                      · {channel.upload ? "Uploads enabled" : "Read only"} ·{" "}
                      {channel.syncedAt
                        ? new Date(channel.syncedAt).toLocaleString()
                        : "No completed sync"}
                    </p>
                    <Row>
                      <Go href="/dashboard">Open dashboard</Go>
                      <Button
                        disabled={
                          busy ||
                          !data.configured ||
                          !["ready", "failed"].includes(channel.status)
                        }
                        onClick={() => run("sync")}
                      >
                        Sync now
                      </Button>
                      <Button disabled={busy} onClick={() => run("remove")}>
                        Disconnect
                      </Button>
                    </Row>
                  </>
                )}
                {!data.configured ? (
                  <>
                    <h2>Google setup required</h2>
                    <p>
                      Enable YouTube Data API v3 and YouTube Analytics API in
                      Google Cloud. Add this redirect URI to your web client.
                    </p>
                    <code style={{ overflowWrap: "anywhere" }}>
                      {data.callback}
                    </code>
                    <p>
                      Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and
                      YOUTUBE_TOKEN_KEY in be/.env and restart the API.
                    </p>
                    <Button onClick={reload}>Check again</Button>
                  </>
                ) : (
                  <>
                    <label>
                      <input
                        type="checkbox"
                        checked={analytics}
                        onChange={(e) => toggle(e.target.checked)}
                      />{" "}
                      Include read-only YouTube Analytics
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={upload}
                        onChange={(e) => allow(e.target.checked)}
                      />{" "}
                      Allow video uploads after approval
                    </label>
                    <Button
                      tone="lime"
                      disabled={busy}
                      onClick={() => run("connect")}
                    >
                      {busy
                        ? "Working…"
                        : channel
                        ? "Add or reconnect channel"
                        : "Connect YouTube"}
                    </Button>
                  </>
                )}
                {!channel && (
                  <Button
                    onClick={() => {
                      update({ sample: !state.sample });
                      router.push("/dashboard");
                    }}
                  >
                    {state.sample
                      ? "Exit sample channel"
                      : "Explore sample channel"}
                  </Button>
                )}
              </>
            )}
          </Stack>
        </Card>
      </Stack>
      <Card>
        <Stack>
          <h2>What you share</h2>
          <p>
            Channel details, statistics and up to 50 recent uploads, including
            private videos. Optional analytics covers the last 28 completed
            days. Sync runs daily while the server is running.
          </p>
          <p>
            Upload permission is optional. Select every permission you want to
            keep when reconnecting. Every upload requires separate approval.
            Disconnecting deletes stored channel media and local upload records.
          </p>
          <Action href="/privacy">Review data use</Action>
          <a href="https://myaccount.google.com/connections">
            Manage Google access ↗
          </a>
        </Stack>
      </Card>
    </Split>
  );
}
const Metrics = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(155px, 100%), 1fr));
  gap: 14px;
  strong {
    font-size: clamp(22px, 2vw, 32px);
    display: block;
    margin-top: 8px;
    letter-spacing: -0.04em;
  }
`;
const fmt = (n?: string | number | null) =>
  n == null ? "—" : Number(n).toLocaleString();
export function Live({ channel: c }: { channel: Channel }) {
  const s = c.snapshot,
    r = s?.report;
  return (
    <Stack>
      <Art caption={"YouTube · " + c.status} title={c.title}>
        <p>
          {c.syncedAt
            ? "Last sync " + new Date(c.syncedAt).toLocaleString()
            : "Awaiting first sync"}
        </p>
        <Row>
          <Go href="/connect">Manage connection</Go>
          <Go href="/channel">Channel DNA</Go>
        </Row>
      </Art>
      {["failed", "reconnect"].includes(c.status) && (
        <Card role="alert">
          Sync stopped.{" "}
          {c.status === "failed"
            ? "Check your API settings and retry."
            : "Reconnect to restore channel access."}
        </Card>
      )}
      {s?.videos.length === 0 && (
        <Card>
          <Stack>
            <h2>Plan your first video</h2>
            <p>
              Build your channel profile before your first upload. No AI key
              required.
            </p>
            <Action href="/channel">Set up Channel DNA →</Action>
          </Stack>
        </Card>
      )}
      {s && (
        <>
          <Metrics>
            {[
              ["Subscribers", s.subscribers],
              ["Channel views", s.views],
              ["Public videos", s.uploads],
            ].map(([label, n]) => (
              <Card key={label}>
                {label}
                <strong>{fmt(n)}</strong>
              </Card>
            ))}
          </Metrics>
          {r ? (
            <>
              <h2>
                Analytics · {r.startDate} – {r.endDate}
              </h2>
              <Metrics>
                {Object.entries({
                  views: "Views",
                  estimatedMinutesWatched: "Watch minutes",
                  averageViewDuration: "Avg. seconds",
                  subscribersGained: "Subscribers gained",
                  subscribersLost: "Subscribers lost",
                }).map(([k, label]) => (
                  <Card key={k}>
                    {label}
                    <strong>{fmt(r.metrics[k])}</strong>
                  </Card>
                ))}
              </Metrics>
            </>
          ) : (
            <p>
              {c.analytics
                ? "Analytics unavailable for this period."
                : "Reconnect with analytics enabled for watch time and audience metrics."}
            </p>
          )}
          <Card>
            <Stack>
              <h2>Recent uploads</h2>
              {!s.videos.length && <p>No uploads available.</p>}
              {s.videos.map((v) => (
                <ListRow key={v.id}>
                  <a
                    href={
                      "https://www.youtube.com/watch?v=" +
                      encodeURIComponent(v.id)
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    {v.snippet.title} ↗
                  </a>
                  <small>
                    {v.snippet.publishedAt?.slice(0, 10)} ·{" "}
                    {fmt(v.statistics?.viewCount)} views
                  </small>
                </ListRow>
              ))}
            </Stack>
          </Card>
        </>
      )}
    </Stack>
  );
}
