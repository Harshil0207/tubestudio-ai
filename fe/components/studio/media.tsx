"use client";
import {
  useEffect,
  useCallback,
  useRef,
  useState,
  type ReactNode,
} from "react";
import styled from "styled-components";
import { Sparkles, Upload } from "lucide-react";
import { Button, Row } from "../ui";
import { api } from "../api";
import {
  Action,
  Art,
  Card,
  Fields,
  Go,
  Grid,
  ListRow,
  Pill,
  Split,
  Spread,
  Stack,
  Chip,
} from "./system";
import { useStudio } from "./model";
import { useChannel } from "./youtube";
const MB = 1048576;
type Page = "thumbnail" | "video" | "publish" | "feedback";
type Details = {
  title: string;
  description: string;
  privacy: string;
  children: boolean;
  synthetic: boolean;
  cover: string | null;
  publishAt: string | null;
};
type Asset = {
  options?: { progress?: number } | null;
  id: string;
  mime: string;
  size: number;
  received: number;
  status: string;
  name: string;
  project: string;
  createdAt: string;
  publication: null | {
    metadata: Details;
    approvedAt: string;
    sent: number;
    actualPrivacy: string | null;
    status: string;
    videoId: string | null;
  };
};
type Library = { assets: Asset[]; ffmpeg: boolean; upload: boolean };
type Props = {
  owner: string;
  channelId: string;
  title: string;
  library: Library;
  run: (action: () => Promise<void>, notice?: string) => void;
  save: (blob: Blob, name: string) => Promise<string>;
};
type Concept = { caption: string; color: string; direction: string };
type Report = {
  analyticsAuthorized?: boolean;
  retention?: null | {
    startDate: string;
    endDate: string;
    points: { position: number; watchRatio: number }[];
  };
  baseline: number | null;
  at: string;
  video: {
    snippet: { title: string; publishedAt: string };
    status: { uploadStatus: string; privacyStatus: string };
    statistics: {
      viewCount?: string;
      likeCount?: string;
      commentCount?: string;
    };
  };
  report: null | {
    startDate: string;
    endDate: string;
    views: number;
    minutes: number;
    averageSeconds: number;
    subscribers: number;
  };
};
const Layout = styled.div`
  min-width: 0;
  overflow-wrap: anywhere;
  video,
  canvas,
  img {
    background: #101113;
    display: block;
    width: 100%;
    max-height: 490px;
    object-fit: contain;
    border-radius: 15px;
  }
  select,
  input,
  textarea {
    color: inherit;
  }
  fieldset {
    min-width: 0;
    border: none;
    padding: 0;
    margin: 0;
  }
  button:disabled {
    opacity: 0.55;
  }
  progress {
    width: 100%;
    accent-color: var(--lime);
  }
  [role="alert"] {
    color: #ffafa4;
  }
  summary {
    cursor: pointer;
    color: var(--mint);
  }
`;
const base = (owner: string) => "/api/v1/media/" + owner;
const source = (owner: string, id: string) => base(owner) + "/" + id + "/file";
async function call<T>(
  url: string,
  body?: unknown,
  method = body ? "POST" : "GET",
  retry = true
): Promise<T> {
  const binary = body instanceof Blob;
  const r = await fetch(url, {
    method,
    headers: {
      "Content-Type": binary ? "application/octet-stream" : "application/json",
    },
    body: binary ? body : JSON.stringify(body),
    cache: "no-store",
  });
  if (r.status === 401 && retry) {
    await api("me");
    return call(url, body, method, false);
  }
  if (!r.ok) {
    const e = await r.json().catch(() => null);
    throw Error(
      r.status === 404
        ? "Media service unavailable. Restart the updated backend and retry."
        : e?.message || "Request failed. Retry after checking your connection."
    );
  }
  return r.json();
}
export function Media({
  page,
  fallback,
}: {
  page: Page;
  fallback?: ReactNode;
}) {
  const { channel, data, error, reload } = useChannel();
  if (!data)
    return error ? (
      <Card>
        {error}
        <Button onClick={reload}>Retry</Button>
      </Card>
    ) : (
      <Card>Loading channel…</Card>
    );
  if (!channel) return fallback ?? null;
  return (
    <Desk
      key={channel.id}
      page={page}
      owner={channel.id}
      channelId={channel.channelId}
      title={channel.title}
    />
  );
}
function Desk({
  owner,
  page,
  title,
  channelId,
}: {
  owner: string;
  page: Page;
  title: string;
  channelId: string;
}) {
  const [library, set] = useState<Library>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [notice, tell] = useState(""),
    [progress, track] = useState(0);
  const {
    state: { draft: d },
  } = useStudio();
  const cancel = useRef(false);
  const load = useCallback(async () => {
    set(await call<Library>(base(owner)));
  }, [owner]);
  const pending = library?.assets.some(
    (a) =>
      ["queued", "rendering"].includes(a.status) ||
      ["queued", "uploading", "thumbnail pending"].includes(
        a.publication?.status || ""
      )
  );
  useEffect(() => {
    const refresh = () => load().catch((e) => fail(e.message));
    void refresh();
    const t = pending ? setInterval(refresh, 6000) : undefined;
    return () => clearInterval(t);
  }, [load, pending]);
  async function run(action: () => Promise<void>, notice = "") {
    if (busy) return;
    wait(true);
    fail("");
    tell("");
    cancel.current = false;
    try {
      await action();
      tell(notice);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      track(0);
      await load().catch((e) => fail(e.message));
      wait(false);
    }
  }
  async function save(blob: Blob, name: string) {
    const a = await call<Asset>(base(owner), {
      name,
      mime: blob.type,
      size: blob.size,
      project: d.projectId || "",
    });
    track(1);
    for (let i = 0; i < blob.size; i += MB) {
      if (cancel.current) {
        await call(base(owner) + "/" + a.id, undefined, "DELETE");
        throw Error("Upload cancelled.");
      }
      await call(
        base(owner) + "/" + a.id + "/parts/" + i,
        blob.slice(i, i + MB),
        "PUT"
      );
      track(Math.ceil((100 * Math.min(blob.size, i + MB)) / blob.size));
    }
    return a.id;
  }
  const props = library && {
    library,
    owner,
    page,
    channelId,
    title,
    run,
    save,
  };
  return (
    <Layout>
      <Stack>
        {error && (
          <Card role="alert">
            {error}{" "}
            <Chip onClick={() => run(async () => {})}>Retry loading</Chip>
          </Card>
        )}
        {busy ? (
          <Card role="status">
            {progress ? (
              <>
                <progress value={progress} max={100} />
                <Row>
                  {progress}% saved{" "}
                  <Chip onClick={() => (cancel.current = true)}>Cancel</Chip>
                </Row>
              </>
            ) : (
              "Working…"
            )}
          </Card>
        ) : (
          notice && <small role="status">{notice}</small>
        )}
        {props ? (
          <fieldset disabled={busy}>
            {page === "thumbnail" ? (
              <Thumbnail {...props} />
            ) : page === "video" ? (
              <Footage {...props} />
            ) : page === "publish" ? (
              <Publish {...props} />
            ) : (
              <Results {...props} />
            )}
          </fieldset>
        ) : (
          !error && <Card>Loading your media…</Card>
        )}
      </Stack>
    </Layout>
  );
}
function Remove({ a, tools }: { a: Asset; tools: Props }) {
  if (a.publication) return null;
  return (
    <Chip
      onClick={() => {
        if (confirm("Remove this file from TubeStudio? This cannot be undone."))
          tools.run(async () => {
            await call(base(tools.owner) + "/" + a.id, undefined, "DELETE");
          }, "File removed.");
      }}
    >
      {["queued", "rendering"].includes(a.status) ? "Cancel render" : "Remove"}
    </Chip>
  );
}

function Thumbnail(t: Props) {
  const {
    state: { draft: d },
    edit,
  } = useStudio();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, bg] = useState<HTMLImageElement>(),
    [concepts, show] = useState<Concept[]>([]),
    [center, align] = useState(false),
    [size, resize] = useState(112),
    [title, setTitle] = useState(d.title);
  const covers = t.library.assets.filter((a) => a.mime === "image/jpeg");
  const text = (d.caption || title || "YOUR NEXT VIDEO").trim();
  useEffect(() => {
    const c = canvas.current!.getContext("2d")!;
    const fill = c.createLinearGradient(0, 0, 1280, 720);
    fill.addColorStop(0, "#0a0b13");
    fill.addColorStop(1, d.color);
    c.fillStyle = fill;
    c.fillRect(0, 0, 1280, 720);
    if (img) {
      const scale = Math.max(1280 / img.width, 720 / img.height),
        w = img.width * scale,
        h = img.height * scale;
      c.drawImage(img, (1280 - w) / 2, (720 - h) / 2, w, h);
      const shade = c.createLinearGradient(0, 0, 1280, 0);
      shade.addColorStop(0, "#000c");
      shade.addColorStop(1, center ? "#0009" : "#0001");
      c.fillStyle = shade;
      c.fillRect(0, 0, 1280, 720);
    } else {
      c.strokeStyle = "#ffffff40";
      c.lineWidth = 3;
      for (let i = 0; i < 36; i++) {
        c.beginPath();
        c.ellipse(1060, 330, 340, 130, i * 0.09, 0, Math.PI * 2);
        c.stroke();
      }
    }
    c.textAlign = center ? "center" : "left";
    c.textBaseline = "middle";
    let font = size,
      lines: string[] = [];
    do {
      c.font = "900 " + font + "px Arial,sans-serif";
      lines = [""];
      for (const word of text.split(/\s+/)) {
        const next = (lines.at(-1) + " " + word).trim();
        if (c.measureText(next).width > (center ? 1100 : 850) && lines.at(-1))
          lines.push(word);
        else lines[lines.length - 1] = next;
      }
      if (font * lines.length < 560) break;
      font -= 4;
    } while (font > 32);
    c.fillStyle = d.color;
    c.fillRect(center ? 555 : 70, 315 - (lines.length * font) / 2, 170, 15);
    c.fillStyle = "white";
    lines.forEach((line, i) =>
      c.fillText(
        line,
        center ? 640 : 70,
        365 + (i - (lines.length - 1) / 2) * font,
        center ? 1100 : 860
      )
    );
  }, [img, d.color, text, center, size]);
  function generate() {
    t.run(async () => {
      const ctx = await call<{
        provider: null | { model: string; provider: string };
        fingerprint: string;
      }>("/api/v1/studio/" + t.owner);
      if (!ctx.provider)
        throw Error("Add your provider key in Settings to generate concepts.");
      if (
        !confirm(
          "Send this title and your channel preferences to " +
            ctx.provider.provider +
            " using " +
            ctx.provider.model +
            " for thumbnail concepts? Charges may apply."
        )
      )
        return;
      const result = await call<{ concepts: Concept[] }>(
        "/api/v1/studio/" + t.owner + "/thumbnail",
        {
          title,
          ai: {
            ...ctx.provider,
            fingerprint: ctx.fingerprint,
            confirmed: true,
          },
        }
      );
      show(result.concepts);
    });
  }
  return (
    <Stack>
      <Split>
        <Stack>
          <Card>
            <Stack>
              <Spread>
                <h2>Thumbnail Studio</h2>
                <Pill>1280 × 720</Pill>
              </Spread>
              <canvas
                width="1280"
                height="720"
                ref={canvas}
                aria-label="Thumbnail preview"
              />
              <Row>
                <Button
                  tone="lime"
                  onClick={() =>
                    t.run(async () => {
                      const blob = await new Promise<Blob>((resolve, reject) =>
                        canvas.current!.toBlob(
                          (b) =>
                            b
                              ? resolve(b)
                              : reject(Error("Image export failed.")),
                          "image/jpeg",
                          0.91
                        )
                      );
                      await t.save(blob, text.slice(0, 80) + ".jpg");
                    }, "Saved a new thumbnail version.")
                  }
                >
                  Save version
                </Button>
                <Button
                  onClick={() => {
                    const link = document.createElement("a");
                    link.href = canvas.current!.toDataURL();
                    link.download = "thumbnail.png";
                    link.click();
                  }}
                >
                  Export PNG
                </Button>
              </Row>
              <p>
                {text.split(/\s+/).length > 6
                  ? "Try six words or fewer for easier reading on small screens."
                  : "Check that your headline is readable at a glance."}
              </p>
            </Stack>
          </Card>
          {concepts.map((c) => (
            <Card key={c.caption}>
              <Stack>
                <h3>{c.caption}</h3>
                <p>{c.direction}</p>
                <Chip
                  onClick={() => edit({ caption: c.caption, color: c.color })}
                >
                  Apply headline and color
                </Chip>
              </Stack>
            </Card>
          ))}
        </Stack>
        <Card>
          <Fields>
            <label>
              Video topic
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
              />
            </label>
            <Button disabled={!title.trim()} onClick={generate}>
              <Sparkles size={16} />
              Generate AI concepts
            </Button>
            <label>
              Headline
              <input
                value={d.caption}
                maxLength={80}
                onChange={(e) => edit({ caption: e.target.value })}
              />
            </label>
            <label>
              Background image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  t.run(async () => {
                    if (file.size > 10 * MB)
                      throw Error("Choose an image under 10 MiB.");
                    const image = new Image(),
                      url = URL.createObjectURL(file);
                    try {
                      image.src = url;
                      await image.decode();
                      bg(image);
                    } finally {
                      URL.revokeObjectURL(url);
                    }
                  });
                }}
              />
            </label>
            {img && <Chip onClick={() => bg(undefined)}>Clear background</Chip>}
            <label>
              Color
              <input
                type="color"
                value={d.color}
                onChange={(e) => edit({ color: e.target.value })}
              />
            </label>
            <label>
              Font size · {size}
              <input
                type="range"
                min={52}
                max={152}
                value={size}
                onChange={(e) => resize(Number(e.target.value))}
              />
            </label>
            <Row>
              <Chip aria-pressed={!center} onClick={() => align(false)}>
                Left
              </Chip>
              <Chip aria-pressed={center} onClick={() => align(true)}>
                Center
              </Chip>
            </Row>
            <Go href="/video-studio">Video Studio</Go>
          </Fields>
        </Card>
      </Split>
      <h2>Saved covers · {covers.length}</h2>
      <Grid>
        {covers.map((a) => (
          <Card key={a.id}>
            <Stack>
              {a.status === "ready" && (
                <img loading="lazy" src={source(t.owner, a.id)} alt={a.name} />
              )}
              <small>
                {a.name} · {new Date(a.createdAt).toLocaleString()}
              </small>
              <Row>
                {a.status === "ready" && (
                  <a href={source(t.owner, a.id)} download="cover.jpg">
                    Download JPEG
                  </a>
                )}
                <Remove a={a} tools={t} />
              </Row>
            </Stack>
          </Card>
        ))}
      </Grid>
    </Stack>
  );
}
function Footage(t: Props) {
  const [selected, pick] = useState(""),
    [start, seek] = useState(0),
    [length, trim] = useState(30),
    [vertical, crop] = useState(false),
    [mute, silence] = useState(false);
  const list = t.library.assets.filter((a) => a.mime.startsWith("video/"));
  const active =
    list.find((a) => a.id === selected && a.status === "ready") ||
    list.find((a) => a.status === "ready");
  return (
    <Stack>
      <Split>
        <Stack>
          <Art caption="Video Studio" title="Footage and cuts" index={1}>
            <p>MP4 or WebM · 256 MiB per file · Local development storage</p>
          </Art>
          <Card>
            <Fields>
              <label>
                <Upload size={18} /> Upload footage
                <input
                  type="file"
                  accept="video/mp4,video/webm"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    e.target.value = "";
                    t.run(async () => {
                      if (file.size > 256 * MB)
                        throw Error("File exceeds 256 MiB.");
                      pick(await t.save(file, file.name));
                    }, "Footage saved.");
                  }}
                />
              </label>
              {active && (
                <>
                  <video
                    key={active.id}
                    controls
                    preload="metadata"
                    src={source(t.owner, active.id)}
                  />
                  <Spread>
                    <h3>{active.name}</h3>
                    <a href={source(t.owner, active.id)} download={active.name}>
                      Export file
                    </a>
                  </Spread>
                </>
              )}
            </Fields>
          </Card>
        </Stack>
        <Card>
          <Fields>
            <Spread>
              <h2>Clip settings</h2>
              <Pill>{t.library.ffmpeg ? "FFmpeg ready" : "Offline"}</Pill>
            </Spread>
            {t.library.ffmpeg ? (
              <>
                <label>
                  Start in seconds
                  <input
                    type="number"
                    min={0}
                    max={3600}
                    value={start}
                    onChange={(e) => seek(+e.target.value)}
                  />
                </label>
                <label>
                  Length in seconds
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={length}
                    onChange={(e) => trim(+e.target.value)}
                  />
                </label>
                <Row>
                  <Chip aria-pressed={vertical} onClick={() => crop(!vertical)}>
                    Vertical crop 9:16
                  </Chip>
                  <Chip aria-pressed={mute} onClick={() => silence(!mute)}>
                    Mute
                  </Chip>
                </Row>
                <Button
                  tone="lime"
                  disabled={
                    !active ||
                    start < 0 ||
                    start > 3600 ||
                    length < 1 ||
                    length > 600
                  }
                  onClick={() =>
                    active &&
                    t.run(async () => {
                      await call(base(t.owner) + "/" + active.id + "/render", {
                        start,
                        length,
                        vertical,
                        mute,
                      });
                    }, "Render queued. You can leave this page.")
                  }
                >
                  Render clip
                </Button>
              </>
            ) : (
              <p>
                Run <code>npm run setup:ffmpeg</code> in the backend folder,
                then reload. Finished videos can still be uploaded.
              </p>
            )}
            <Go href="/publishing" tone="lime">
              Review publishing
            </Go>
          </Fields>
        </Card>
      </Split>
      <h2>Channel files</h2>
      {!list.length && <Card>Upload your first video to begin.</Card>}
      {list.map((a) => (
        <Card key={a.id}>
          <Spread>
            <div>
              <h3>{a.name}</h3>
              {a.status === "rendering" && (
                <progress
                  max={100}
                  value={a.options?.progress || 0}
                  aria-label="Render progress"
                />
              )}
              {a.status === "failed" && (
                <p role="alert">
                  Check that the source plays and that the start time is inside
                  the video, then retry a shorter clip.
                </p>
              )}
              <small>
                {a.status} · {(a.received / MB).toFixed(1)} MiB
              </small>
            </div>
            <Row>
              {a.status === "ready" && (
                <Chip
                  aria-pressed={active?.id === a.id}
                  onClick={() => pick(a.id)}
                >
                  Preview
                </Chip>
              )}
              <Remove a={a} tools={t} />
            </Row>
          </Spread>
        </Card>
      ))}
    </Stack>
  );
}
function Publish(t: Props) {
  const { channel } = useChannel();
  const [verified, verify] = useState<{
    channelId: string;
    title: string;
    checkedAt: string;
  }>();
  async function authorize() {
    if (
      !confirm(
        "Continue to Google and request permission to upload videos for " +
          t.title +
          "? Choose this same channel. This step will not upload a video."
      )
    )
      return;
    t.run(async () => {
      const { url } = await call<{ url: string }>("/api/v1/youtube/connect", {
        analytics: !!channel?.analytics,
        upload: true,
      });
      location.assign(url);
    });
  }
  function checkChannel() {
    verify(undefined);
    check(false);
    t.run(async () => {
      const result = await call<{
        channelId: string;
        title: string;
        checkedAt: string;
      }>(base(t.owner) + "/verify", {});
      if (result.channelId !== t.channelId)
        throw Error("Selected channel changed. Refresh and review again.");
      verify(result);
    });
  }

  const {
    state: { draft: d },
  } = useStudio();
  const [asset, select] = useState(""),
    [cover, choose] = useState(""),
    [title, name] = useState(d.title.slice(0, 100)),
    [description, describe] = useState(d.description),
    [privacy, visibility] = useState("private"),
    [date, schedule] = useState(""),
    [kids, audience] = useState(""),
    [ai, disclose] = useState(""),
    [review, check] = useState(false);
  const list = t.library.assets.filter(
    (a) => a.status === "ready" && !a.publication
  );
  const file = list.find((a) => a.id === asset);
  const image = list.find((a) => a.id === cover);
  const jobs = t.library.assets.filter((a) => a.publication);
  function approve() {
    if (!file || !review || !kids || !ai || !verified) return;
    const details = {
      title,
      description,
      privacy,
      children: kids === "yes",
      synthetic: ai === "yes",
      cover: cover || null,
      publishAt: date ? new Date(date).toISOString() : null,
    };
    if (
      !confirm(
        "Upload “" +
          title +
          "” (" +
          file.name +
          ") to " +
          t.title +
          " on YouTube? " +
          (date
            ? "Scheduled public release " + new Date(date).toLocaleString()
            : privacy.toUpperCase()) +
          " · " +
          (image?.name || "Automatic thumbnail") +
          ". This will send your video now."
      )
    )
      return;
    t.run(async () => {
      await call(base(t.owner) + "/" + asset + "/approve", {
        approved: true,
        assetId: asset,
        channelId: t.channelId,
        details,
      });
      select("");
      check(false);
    }, "Approved. Track the upload below.");
  }
  return (
    <Stack>
      <Split>
        <Stack>
          <Art caption="YouTube publishing" title={t.title}>
            <p>
              Review the final file, audience and visibility before sending it
              to YouTube.
            </p>
          </Art>
          <Card>
            <Stack>
              <Spread>
                <h2>Destination</h2>
                <Pill>
                  {verified
                    ? "Verified"
                    : t.library.upload
                    ? "Check access"
                    : "Read only"}
                </Pill>
              </Spread>
              {verified ? (
                <p>
                  {verified.title} · {verified.channelId} · Checked{" "}
                  {new Date(verified.checkedAt).toLocaleTimeString()}
                </p>
              ) : (
                <p>
                  Confirm the destination with Google before approving. Nothing
                  is uploaded during verification.
                </p>
              )}
              {t.library.upload ? (
                <Button onClick={checkChannel}>
                  {verified ? "Check again" : "Verify YouTube access"}
                </Button>
              ) : (
                <Button tone="lime" onClick={authorize}>
                  Authorize YouTube uploads
                </Button>
              )}
              <Action href="/connect">Manage permissions</Action>
            </Stack>
          </Card>
          <Card>
            <Stack>
              {file ? (
                <video
                  controls
                  preload="metadata"
                  key={file.id}
                  src={source(t.owner, file.id)}
                />
              ) : (
                <Go href="/video-studio">Manage footage</Go>
              )}
              {image && (
                <img src={source(t.owner, image.id)} alt="Chosen thumbnail" />
              )}
              <h3>{title || "Untitled"}</h3>
              <p>{description}</p>
              <Pill>
                {date
                  ? "Scheduled · " + new Date(date).toLocaleString()
                  : privacy}
              </Pill>
            </Stack>
          </Card>
        </Stack>
        <Card>
          <form
            onChangeCapture={() => check(false)}
            onSubmit={(e) => {
              e.preventDefault();
              approve();
            }}
          >
            <Fields>
              <label>
                Final video
                <select
                  required
                  value={asset}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">Choose a file</option>
                  {list
                    .filter((a) => a.mime.startsWith("video/"))
                    .map((a) => (
                      <option value={a.id} key={a.id}>
                        {a.name} · {new Date(a.createdAt).toLocaleString()}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Title
                <input
                  required
                  maxLength={100}
                  value={title}
                  onChange={(e) => name(e.target.value)}
                />
              </label>
              <label>
                Description
                <textarea
                  maxLength={4000}
                  value={description}
                  onChange={(e) => describe(e.target.value)}
                />
              </label>
              <label>
                Thumbnail
                <select value={cover} onChange={(e) => choose(e.target.value)}>
                  <option value="">YouTube automatic</option>
                  {list
                    .filter((a) => a.mime === "image/jpeg")
                    .map((a) => (
                      <option value={a.id} key={a.id}>
                        {a.name} · {new Date(a.createdAt).toLocaleString()}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Visibility
                <select
                  value={privacy}
                  onChange={(e) => {
                    visibility(e.target.value);
                    schedule("");
                  }}
                >
                  {["private", "unlisted", "public"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {privacy === "private" && (
                <label>
                  Optional public release · local time
                  <input
                    type="datetime-local"
                    value={date}
                    onChange={(e) => schedule(e.target.value)}
                  />
                </label>
              )}
              <label>
                Made for kids?
                <select
                  required
                  value={kids}
                  onChange={(e) => audience(e.target.value)}
                >
                  <option value="">Select audience</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </label>
              <label>
                Contains realistic altered or synthetic content?
                <select
                  required
                  value={ai}
                  onChange={(e) => disclose(e.target.value)}
                >
                  <option value="">Select disclosure</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </label>
              {t.library.upload ? (
                <>
                  <label>
                    <input
                      type="checkbox"
                      style={{ width: 20 }}
                      checked={review}
                      onChange={(e) => check(e.target.checked)}
                    />
                    I reviewed the file, rights, metadata and visibility.
                  </label>
                  <Button
                    type="submit"
                    tone="red"
                    disabled={
                      !verified ||
                      !review ||
                      !file ||
                      !kids ||
                      !ai ||
                      !title.trim()
                    }
                  >
                    Approve YouTube upload
                  </Button>
                </>
              ) : (
                <Action href="/connect">
                  Enable upload permission in connection settings
                </Action>
              )}
            </Fields>
          </form>
        </Card>
      </Split>
      <h2>Upload history</h2>
      {jobs.length === 0 && <Card>No approved uploads.</Card>}
      {jobs.map((a) => (
        <Card key={a.id}>
          <Stack>
            <Spread>
              <h3>{a.publication!.metadata.title}</h3>
              <Pill>{a.publication!.status}</Pill>
            </Spread>
            <progress value={a.publication!.sent} max={a.size} />
            <small>
              {a.name} ·{" "}
              {a.publication!.actualPrivacy ||
                "Requested " + a.publication!.metadata.privacy}{" "}
              · {a.publication!.metadata.publishAt || "No scheduled release"}
            </small>
            {a.publication!.videoId && (
              <a
                href={
                  "https://www.youtube.com/watch?v=" + a.publication!.videoId
                }
                target="_blank"
                rel="noreferrer"
              >
                View on YouTube ↗
              </a>
            )}
            {a.publication!.status === "needs review" && (
              <Button
                onClick={() => {
                  if (
                    confirm(
                      "Check YouTube Studio first. Retry the approved upload with the original visibility and metadata?"
                    )
                  )
                    t.run(async () => {
                      await call(base(t.owner) + "/" + a.id + "/retry", {
                        approved: true,
                      });
                    });
                }}
              >
                Retry approved upload
              </Button>
            )}
          </Stack>
        </Card>
      ))}
      <Go href="/analytics">Performance feedback</Go>
    </Stack>
  );
}
function Results(t: Props) {
  const [data, show] = useState<Report>();
  const jobs = t.library.assets.filter((a) => a.publication?.videoId);
  const r = data?.report;
  const retention = data?.retention;
  return (
    <Card>
      <Stack>
        <Spread>
          <h2>Performance feedback</h2>
          <Pill>TubeStudio uploads</Pill>
        </Spread>
        {!jobs.length && (
          <p>
            After you upload through TubeStudio, check video processing,
            visibility and available analytics here.
          </p>
        )}
        {jobs.map((a) => (
          <ListRow key={a.id}>
            <div>
              {a.publication!.metadata.title}
              <small>
                {new Date(a.publication!.approvedAt).toLocaleDateString()}
              </small>
            </div>
            <Chip
              onClick={() =>
                t.run(async () => {
                  show(undefined);
                  show(
                    await call<Report>(base(t.owner) + "/" + a.id + "/feedback")
                  );
                })
              }
            >
              Check performance
            </Chip>
          </ListRow>
        ))}
        {data && (
          <>
            <h3>{data.video.snippet.title}</h3>
            <p>
              {data.video.status.uploadStatus} ·{" "}
              {data.video.status.privacyStatus} · YouTube ·{" "}
              {new Date(data.at).toLocaleString()}
            </p>
            <Grid>
              {Object.entries({
                Views: data.video.statistics.viewCount,
                Likes: data.video.statistics.likeCount,
                Comments: data.video.statistics.commentCount,
              }).map(([label, value]) => (
                <Card key={label}>
                  <small>Lifetime {label}</small>
                  <h2>{value ?? "Unavailable"}</h2>
                </Card>
              ))}
            </Grid>
            {r ? (
              <>
                <h3>
                  {r.startDate} – {r.endDate}
                </h3>
                <p>
                  {r.views} views · {r.minutes} watch minutes ·{" "}
                  {r.averageSeconds} seconds average · {r.subscribers}{" "}
                  subscribers gained
                </p>
                <p>
                  {r.views
                    ? (data.baseline === null
                        ? "No matching channel baseline yet."
                        : "Channel average for this period was " +
                          data.baseline +
                          " seconds, including this upload. The difference is " +
                          (r.averageSeconds - data.baseline) +
                          " seconds.") +
                      " Compare similar lengths and formats before drawing conclusions."
                    : "Wait for more viewing data before evaluating this upload."}
                </p>
              </>
            ) : (
              <p>
                Video analytics unavailable. Check permission and allow time for
                reporting.
              </p>
            )}
            <h3>Audience retention</h3>
            {retention?.points.length ? (
              <>
                <p>{retention.startDate} – {retention.endDate} · YouTube Analytics</p>
                <details>
                  <summary>View watch ratio by position</summary>
                  <table>
                    <thead><tr><th scope="col">Video position</th><th scope="col">Watch ratio</th></tr></thead>
                    <tbody>{retention.points.map(({ position, watchRatio }, i) => (
                      <tr key={i}><td>{(position * 100).toFixed(0)}%</td><td>{(watchRatio * 100).toFixed(1)}%</td></tr>
                    ))}</tbody>
                  </table>
                </details>
              </>
            ) : data.analyticsAuthorized === false ? (
              <Go href="/connect">Connect with Analytics permission</Go>
            ) : (
              <p>YouTube has no retention report available for this video and date range.</p>
            )}
          </>
        )}
      </Stack>
    </Card>
  );
}
