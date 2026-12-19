"use client";
import { useEffect, useState, useCallback, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import {
  ChevronLeft,
  ChevronRight,
  Star,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { api } from "../api";
import { Button, Row } from "../ui";
import {
  Action,
  Art,
  Card,
  Chip,
  Fields,
  Go,
  Grid,
  ListRow,
  Pill,
  Split,
  Spread,
  Stack,
} from "./system";
import { initial, localDay, useStudio } from "./model";
import { useChannel } from "./youtube";
import { Month } from "./month";
import { ResearchSources } from "./research-sources";

type Page = "ideas" | "discover" | "scripts" | "calendar" | "competitors";
type Project = {
  id: string;
  revision: number;
  title: string;
  hook: string;
  format: string;
  stage: string;
  planned: string | null;
  origin: string;
  favourite: boolean;
  createdAt: string;
  _count: { versions: number };
  brief: {
    points: string[];
    topic: string;
    effort: string;
    score: number | null;
    factors: { label: string; value: number; max: number }[];
  };
};
type Index = {
  projects: Project[];
  competitors: { id: string; externalId: string }[];
  preferences: Record<string, string>;
  titles: string[];
  provider: null | { model: string; provider: string };
  fingerprint: string;
};
type Report = {
  externalId: string;
  title: string;
  own: number;
  terms: { term: string; ids: string[]; shared: boolean }[];
  clips: {
    id: string;
    title: string;
    date: string;
    viewCount?: string;
    likeCount?: string;
    commentCount?: string;
  }[];
};
type Version = { id: string; content: string; createdAt: string };
const Surface = styled.div`
  overflow-wrap: anywhere;
  min-width: 0;
  summary {
    cursor: pointer;
    padding: 8px 0;
    color: var(--mint);
  }
  details p {
    white-space: pre-line;
  }
  input,
  select,
  textarea {
    color: inherit;
  }
  button:disabled {
    opacity: 0.55;
  }
  [role="alert"] {
    color: #ffb3ad;
  }
  a:hover {
    text-decoration: underline;
  }
  fieldset {
    min-width: 0;
    border: 0;
    padding: 0;
    margin: 0;
  }
`;
const Score = styled.b`
  display: grid;
  place-items: center;
  width: 54px;
  aspect-ratio: 1;
  border-radius: 50%;
  font-size: 19px;
  background: radial-gradient(closest-side, #171b1b 84%, transparent 86%),
    conic-gradient(var(--lime) var(--progress), #353a39 0);
`;
const Block = styled(Card)`
  transition: border-color 0.2s;
  &:hover {
    border-color: #505955;
  }
  h3 {
    line-height: 1.35;
  }
  small {
    line-height: 1.5;
  }
`;
async function request<T>(
  url: string,
  method = "GET",
  body?: unknown,
  retry = true
): Promise<T> {
  const r = await fetch("/api/v1/studio/" + url, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (r.status === 401 && retry) {
    await api("me");
    return request(url, method, body, false);
  }
  if (!r.ok) {
    const e = await r.json().catch(() => null);
    throw Error(
      r.status === 429
        ? "Rate limit reached. Wait a minute before retrying."
        : r.status === 404
        ? "Studio unavailable. Check your connection and restart the updated API."
        : e?.message || "Request failed. Try again."
    );
  }
  return r.json();
}
export function Workflow({
  page,
  fallback,
}: {
  page: Page;
  fallback: ReactNode;
}) {
  const { channel, data, error, reload } = useChannel();
  const { state } = useStudio();
  if (error && !data)
    return (
      <Card>
        {error} <Button onClick={reload}>Retry</Button>
      </Card>
    );
  if (!data) return <Card>Reading channel…</Card>;
  if (!channel)
    return state.sample || page === "scripts" ? (
      fallback
    ) : (
      <Card>
        <Stack>
          <h2>Choose a channel</h2>
          <p>Connect your account to save ideas, scripts and plans.</p>
          <Go href="/connect">Connect YouTube</Go>
        </Stack>
      </Card>
    );
  return (
    <Workspace
      key={channel.id}
      id={channel.id}
      title={channel.title}
      page={page}
    />
  );
}
function Workspace({
  id,
  title,
  page,
}: {
  id: string;
  title: string;
  page: Page;
}) {
  const [data, set] = useState<Index>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [notice, tell] = useState("");
  const { state, update } = useStudio();
  const router = useRouter();
  const load = useCallback(async () => {
    set(await request<Index>(id));
  }, [id]);
  useEffect(() => {
    load().catch((e) => fail(e.message));
  }, [load]);
  async function run(fn: () => Promise<void>, message = "") {
    if (busy) return;
    wait(true);
    fail("");
    tell("");
    try {
      await fn();
      await load();
      tell(message);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function open(p: Project) {
    if (state.draft.projectId !== p.id) {
      if (
        (state.draft.title || state.draft.script) &&
        !confirm("Switch projects? Unsaved changes in this tab will be lost.")
      )
        return;
      let script = "";
      if (p._count.versions) {
        wait(true);
        try {
          const versions = await request<Version[]>(
            id + "/projects/" + p.id + "/versions"
          );
          script = versions[0]?.content || "";
        } catch {
          fail("Cannot open the saved script. Retry before switching.");
          return;
        } finally {
          wait(false);
        }
      }
      update({
        draft: {
          ...initial,
          script,
          projectId: p.id,
          title: p.title,
          date: p.planned || "",
        },
      });
    }
    router.push("/scripts");
  }
  const mutate = (p: Project, patch: object) =>
    request(id + "/projects/" + p.id, "PATCH", {
      ...patch,
      revision: p.revision,
    });
  const patch = (p: Project, values: object) =>
    run(async () => {
      await mutate(p, values);
    }, "Changes saved");
  function destroy(p: Project) {
    if (
      !confirm(
        "Permanently delete this project, its schedule and all saved script versions?"
      )
    )
      return;
    run(async () => {
      await request(id + "/projects/" + p.id, "DELETE", {
        revision: p.revision,
      });
      if (state.draft.projectId === p.id) update({ draft: initial });
    }, "Project deleted");
  }
  const tools = { id, title, run, open, patch, mutate, destroy };
  return (
    <Surface>
      <Stack>
        {error && (
          <Block role="alert">
            {error} <Chip onClick={() => run(async () => {})}>Refresh</Chip>
          </Block>
        )}
        {busy ? (
          <Pill role="status">Working…</Pill>
        ) : notice ? (
          <small role="status">{notice}</small>
        ) : null}
        {data ? (
          <fieldset disabled={busy}>
            {page === "scripts" ? (
              <Scripts
                key={state.draft.projectId || "draft"}
                {...tools}
                data={data}
              />
            ) : page === "calendar" ? (
              <Schedule {...tools} data={data} />
            ) : page === "competitors" ? (
              <Research {...tools} data={data} />
            ) : (
              <Ideas {...tools} data={data} discover={page === "discover"} />
            )}
          </fieldset>
        ) : (
          !error && <Card role="status">Loading workspace…</Card>
        )}
      </Stack>
    </Surface>
  );
}
type Tools = {
  destroy: (p: Project) => void;
  id: string;
  title: string;
  data: Index;
  run: (fn: () => Promise<void>, notice?: string) => Promise<void>;
  open: (p: Project) => void;
  patch: (p: Project, values: object) => void;
  mutate: (p: Project, values: object) => Promise<unknown>;
};
function consent(d: Index, what: string) {
  if (
    !d.provider ||
    !confirm(
      "Send " +
        what +
        " to " +
        d.provider.provider +
        " using " +
        d.provider.model +
        "? Provider charges may apply."
    )
  )
    return;
  return { ...d.provider, confirmed: true, fingerprint: d.fingerprint };
}
function Ideas({
  data,
  id,
  title,
  run,
  open,
  patch,
  destroy,
  discover,
}: Tools & { discover: boolean }) {
  const [topic, type] = useState(""),
    [format, choose] = useState("Long-form"),
    [filter, show] = useState("Active");
  const { projects, preferences, provider } = data;
  const list = projects.filter((p) =>
    filter === "Active"
      ? p.stage !== "Rejected"
      : filter === "Favourites"
      ? p.favourite
      : p.stage === filter
  );
  function generate(paid: boolean) {
    const ai = paid
      ? consent(
          data,
          "your profile, topic, format, up to 20 upload titles (including private titles) and up to 30 previous idea titles with approval or favourite preferences"
        )
      : undefined;
    if (paid && !ai) return;
    run(async () => {
      await request(id + "/ideas", "POST", { format, topic, ai });
      show("Active");
    }, "New ideas added to your library.");
  }
  return (
    <Stack>
      <Split>
        <Art
          index={2}
          caption={title + " · " + (discover ? "Discover" : "Idea studio")}
          title={preferences.niche || "What will you create next?"}
        >
          <p>
            {preferences.audience || "Add a target audience in Channel DNA."}
          </p>
          <Go href="/channel">Channel DNA</Go>
        </Art>
        <Block>
          <Fields>
            <label>
              Topic or creative direction
              <input
                maxLength={100}
                placeholder={preferences.niche || "Enter a topic"}
                value={topic}
                onChange={(e) => type(e.target.value)}
              />
            </label>
            <Row>
              {["Long-form", "Short"].map((t) => (
                <Chip
                  key={t}
                  aria-pressed={format === t}
                  onClick={() => choose(t)}
                >
                  {t}
                </Chip>
              ))}
            </Row>
            <Button tone="lime" onClick={() => generate(false)}>
              Generate local ideas
            </Button>
            {provider ? (
              <Button onClick={() => generate(true)}>
                <Sparkles size={15} /> Generate with {provider.provider}
              </Button>
            ) : (
              <Action href="/settings#ai-provider">Add an AI provider</Action>
            )}
            <small>
              Local templates use English. AI uses your creator preferences.
            </small>
          </Fields>
        </Block>
      </Split>
      {discover && (
        <>
          <YouTubeDiscovery id={id} niche={preferences.niche} useTopic={type} />
          <ResearchSources channel={id} useTopic={type} />
        </>
      )}
      {discover && data.titles.length > 0 && (
        <Block>
          <Stack>
            <h2>Explore a follow-up</h2>
            <p>Use a recent upload as your next topic.</p>
            <Row>
              {data.titles.slice(0, 5).map((t, i) => (
                <Chip key={i} onClick={() => type(t.slice(0, 100))}>
                  {t}
                </Chip>
              ))}
            </Row>
          </Stack>
        </Block>
      )}
      <Spread>
        <h2>Idea library · {list.length}</h2>
        <Go href="/calendar">Production calendar</Go>
      </Spread>
      <Row>
        {[
          "Active",
          "Favourites",
          "Saved",
          "Approved",
          "Scripted",
          "Recorded",
          "Rejected",
        ].map((t) => (
          <Chip key={t} aria-pressed={filter === t} onClick={() => show(t)}>
            {t}
          </Chip>
        ))}
      </Row>
      {list.length === 0 && (
        <Block>
          {projects.length
            ? "No ideas in this view."
            : "Generate a batch above. Each idea is saved to this channel."}
        </Block>
      )}
      <Grid>
        {list.map((p) => (
          <Block key={p.id}>
            <Stack>
              <Spread>
                <Pill>
                  {p.format} · {p.stage}
                </Pill>
                <Chip
                  aria-label={"Favourite " + p.title}
                  aria-pressed={p.favourite}
                  onClick={() => patch(p, { favourite: !p.favourite })}
                >
                  <Star
                    size={16}
                    fill={p.favourite ? "currentColor" : "none"}
                  />
                </Chip>
              </Spread>
              <h3>{p.title}</h3>
              <p>{p.hook}</p>
              <small>
                {p.origin} · {new Date(p.createdAt).toLocaleDateString()}{" "}
                {p.planned && " · " + p.planned}
              </small>
              {p.brief.score !== null && (
                <Row>
                  <Score
                    style={
                      {
                        "--progress": p.brief.score + "%",
                      } as React.CSSProperties
                    }
                  >
                    {p.brief.score}
                  </Score>
                  <small>
                    Opportunity at creation
                    <br />
                    {p.brief.effort} effort
                  </small>
                </Row>
              )}
              <details>
                <summary>Brief and scoring</summary>
                {p.brief.points.map((s, i) => (
                  <p key={i}>
                    {i + 1}. {s}
                  </p>
                ))}
                {p.brief.factors.map((f) => (
                  <ListRow key={f.label}>
                    {f.label}
                    <b>
                      {f.value}/{f.max}
                    </b>
                  </ListRow>
                ))}
                <small>
                  Points earned divided by available points. A planning aid
                  only. No reach or search demand prediction.
                </small>
              </details>
              <details>
                <summary>Edit brief</summary>
                <form
                  key={p.revision}
                  onSubmit={(e) => {
                    e.preventDefault();
                    patch(p, Object.fromEntries(new FormData(e.currentTarget)));
                  }}
                >
                  <Fields>
                    <label>
                      Title
                      <input
                        name="title"
                        maxLength={100}
                        defaultValue={p.title}
                        required
                      />
                    </label>
                    <label>
                      Hook
                      <textarea
                        name="hook"
                        maxLength={300}
                        defaultValue={p.hook}
                        required
                      />
                    </label>
                    <Button type="submit">Save edits</Button>
                  </Fields>
                </form>
                <Chip onClick={() => destroy(p)}>Delete project</Chip>
              </details>
              <Row>
                {(p.stage === "Rejected"
                  ? ["Saved"]
                  : ["Saved", "Approved", "Rejected"]
                )
                  .filter((s) => s !== p.stage)
                  .map((s) => (
                    <Chip
                      key={s}
                      onClick={() => {
                        if (
                          s !== "Rejected" ||
                          !p.planned ||
                          confirm("Reject and remove this date?")
                        )
                          patch(p, { stage: s });
                      }}
                    >
                      {s === "Saved"
                        ? "Save"
                        : s === "Approved"
                        ? "Approve"
                        : "Reject"}
                    </Chip>
                  ))}
                <Chip
                  onClick={() => {
                    type((p.brief.topic || p.title).slice(0, 100));
                    choose(p.format);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  Reuse topic
                </Chip>
              </Row>
              {p.stage !== "Rejected" && (
                <Button tone="lime" onClick={() => open(p)}>
                  {p._count.versions ? "Open script" : "Write script"}
                </Button>
              )}
            </Stack>
          </Block>
        ))}
      </Grid>
    </Stack>
  );
}
type Discovery = {
  topic: string;
  region: string | null;
  checkedAt: string;
  videos: {
    id: string;
    title: string;
    channelTitle: string | null;
    publishedAt: string;
    views: string | null;
  }[];
};
function YouTubeDiscovery({
  id,
  niche,
  useTopic,
}: {
  id: string;
  niche: string;
  useTopic: (topic: string) => void;
}) {
  const [query, setQuery] = useState(niche);
  const [region, setRegion] = useState("");
  const [result, setResult] = useState<Discovery>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function search() {
    if (busy || !query.trim() || (region && !/^[A-Z]{2}$/.test(region))) return;
    setBusy(true);
    setResult(undefined);
    setError("");
    const params = new URLSearchParams({ topic: query.trim() });
    if (region) params.set("region", region);
    try {
      setResult(await request<Discovery>(id + "/discovery?" + params));
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Block>
      <Stack>
        <h2>Recent public YouTube videos</h2>
        <p>Search the last 28 days for examples in your niche.</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}>
          <Fields>
            <label>
              Search topic
              <input required maxLength={100} value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label>
              Viewer country code (optional)
              <input placeholder="IN" maxLength={2} pattern="[A-Z]{2}" value={region} onChange={(e) => setRegion(e.target.value.toUpperCase())} />
            </label>
            <Button disabled={busy || !query.trim()}>{busy ? "Searching…" : "Search YouTube"}</Button>
          </Fields>
        </form>
        {error && <p role="alert">{error}</p>}
        {result && (
          <>
            <small role="status">
              {result.videos.length} results for “{result.topic}”
              {result.region ? " · " + result.region : ""}
              {" · Checked " + new Date(result.checkedAt).toLocaleString()}
            </small>
            {result.videos.map((video) => (
              <ListRow key={video.id}>
                <div>
                  <a href={"https://www.youtube.com/watch?v=" + encodeURIComponent(video.id)} target="_blank" rel="noreferrer">{video.title}</a>
                  <p>
                    {video.channelTitle && video.channelTitle + " · "}
                    {new Date(video.publishedAt).toLocaleDateString()}
                    {video.views !== null && " · " + video.views + " views"}
                  </p>
                </div>
                <Chip onClick={() => useTopic(video.title.slice(0, 100))}>Use as idea topic</Chip>
              </ListRow>
            ))}
          </>
        )}
      </Stack>
    </Block>
  );
}

function Scripts({ data, id, open, run, mutate }: Tools) {
  const {
    state: { draft: d },
    edit,
    update,
  } = useStudio();
  const p = data.projects.find((item) => item.id === d.projectId);
  const [versions, setVersions] = useState<Version[]>([]),
    [issue, issueText] = useState(""),
    [duration, time] = useState(180);
  const url = id + "/projects/" + p?.id;
  const count = p?._count.versions;
  useEffect(() => {
    let live = true;
    if (p?.id)
      request<Version[]>(url + "/versions")
        .then((v) => {
          if (live) {
            setVersions(v);
            issueText("");
          }
        })
        .catch(() => {
          if (live)
            issueText("Could not load saved versions. Refresh this page.");
        });
    return () => {
      live = false;
    };
  }, [url, count, p?.id]);
  function restore(value: string) {
    if (
      !d.script ||
      d.script === value ||
      confirm("Replace the text in your editor? Saved versions will remain.")
    )
      edit({ script: value });
  }
  function save() {
    run(async () => {
      if (p) await mutate(p, { title: d.title, script: d.script });
      else {
        const project = await request<Project>(id + "/projects", "POST", {
          title: d.title,
          format: "Long-form",
          script: d.script,
        });
        edit({ projectId: project.id });
      }
    }, "Version saved to your account.");
  }
  function generate(paid: boolean) {
    if (!p) return;
    if (
      d.script &&
      !confirm("Replace this editor text? Save a version first to keep it.")
    )
      return;
    const ai = paid
      ? consent(
          data,
          "your channel preferences, saved idea title, hook, format, talking points and target length"
        )
      : undefined;
    if (paid && !ai) return;
    run(async () => {
      const result = await request<{ script: string }>(
        url + "/script",
        "POST",
        {
          ai,
          revision: p.revision,
          duration: p.format === "Short" ? Math.min(duration, 60) : duration,
        }
      );
      edit({ script: result.script });
    }, "Draft ready. Review and save a version to keep it.");
  }
  const words = d.script.match(/\S+/g)?.length || 0;
  const foreign = d.projectId && !p;
  return (
    <Stack>
      <Spread>
        <h2>Script Studio</h2>
        <Row>
          <Go href="/ideas">Idea library</Go>
          <Button
            onClick={() => {
              if (
                !d.script ||
                confirm(
                  "Clear this tab’s active draft and start a blank script?"
                )
              )
                update({ draft: initial });
            }}
          >
            New script
          </Button>
        </Row>
      </Spread>
      <Fields>
        <label>
          Project
          <select
            value={p?.id || ""}
            onChange={(e) => {
              const next = data.projects.find((v) => v.id === e.target.value);
              if (next) open(next);
            }}
          >
            <option value="" disabled>
              Choose an idea or saved script
            </option>
            {data.projects.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
        </label>
      </Fields>
      {foreign ? (
        <Block>
          This draft belongs to a different channel. Select a project or start a
          new script.
        </Block>
      ) : (
        <Split>
          <Block>
            <Fields>
              <Spread>
                <Pill>
                  {words} words · {Math.ceil((words * 60) / 145)} sec at 145 wpm
                </Pill>
                <small>{p?.format || "New draft"}</small>
              </Spread>
              <label>
                Video title
                <input
                  maxLength={100}
                  value={d.title}
                  onChange={(e) => edit({ title: e.target.value })}
                />
              </label>
              {p && (
                <>
                  <p>{p.hook}</p>
                  <Row>
                    <Button onClick={() => generate(false)}>
                      Build local outline
                    </Button>
                    {data.provider ? (
                      <Button
                        disabled={d.title !== p.title}
                        onClick={() => generate(true)}
                      >
                        <Sparkles size={15} /> Write with{" "}
                        {data.provider.provider}
                      </Button>
                    ) : (
                      <Action href="/settings#ai-provider">
                        Add AI provider
                      </Action>
                    )}
                  </Row>
                  {data.provider && (
                    <label>
                      AI target length in seconds
                      <input
                        type="number"
                        min={15}
                        max={p.format === "Short" ? 60 : 1200}
                        value={
                          p.format === "Short"
                            ? Math.min(60, duration)
                            : duration
                        }
                        onChange={(e) => time(Number(e.target.value))}
                      />
                    </label>
                  )}
                  {d.title !== p.title && (
                    <small>
                      Save a version before generating with the revised title.
                    </small>
                  )}
                </>
              )}
              <label>
                Script
                <textarea
                  aria-label="Script"
                  rows={19}
                  maxLength={40000}
                  placeholder="Write your script or open a project to generate one…"
                  value={d.script}
                  onChange={(e) => edit({ script: e.target.value })}
                />
              </label>
              <small>Edits stay in this tab until you save a version.</small>
              <Row>
                <Button
                  tone="lime"
                  disabled={!d.title.trim() || !words}
                  onClick={save}
                >
                  Save version
                </Button>
                {words > 0 && (
                  <a
                    href={
                      "data:text/plain;charset=utf-8," +
                      encodeURIComponent(d.script)
                    }
                    download="script.txt"
                  >
                    Export TXT
                  </a>
                )}
                <Go href="/thumbnails">Design thumbnail</Go>
              </Row>
            </Fields>
          </Block>
          <Stack>
            <Art
              index={1}
              title={String(count || 0) + " versions"}
              caption="Script archive"
            >
              <Go href="/calendar">Plan production</Go>
            </Art>
            <Block>
              <Stack>
                <h2>Saved versions</h2>
                {issue && <p role="alert">{issue}</p>}
                {!count ? (
                  <p>No saved versions yet.</p>
                ) : (
                  <Archive
                    key={url}
                    versions={versions}
                    count={count}
                    restore={restore}
                  />
                )}
              </Stack>
            </Block>
          </Stack>
        </Split>
      )}
    </Stack>
  );
}
function Archive({
  versions,
  count,
  restore,
}: {
  versions: Version[];
  count: number;
  restore: (s: string) => void;
}) {
  return (
    <>
      {versions.map((v, i) => (
        <details key={v.id} open={i === 0}>
          <summary>
            Version {count - i} · {new Date(v.createdAt).toLocaleString()}
          </summary>
          <p>{v.content}</p>
          <Chip onClick={() => restore(v.content)}>Restore</Chip>
        </details>
      ))}
      {count > 50 && <small>Showing the latest 50 versions.</small>}
    </>
  );
}
function Research({ id, data, run }: Tools) {
  const [report, set] = useState<Report>(),
    [handle, type] = useState("");
  function analyze(handle: string) {
    run(async () =>
      set(await request<Report>(id + "/competitors", "POST", { handle }))
    );
  }
  return (
    <Stack>
      <Split>
        <Stack>
          <Art
            caption="Competitor intelligence"
            title="Compare public uploads"
            index={1}
          >
            <p>
              Analyze a channel by handle or channel ID. Only public videos are
              included.
            </p>
          </Art>
          <Block>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                analyze(handle);
              }}
            >
              <Fields>
                <label>
                  YouTube handle or ID
                  <input
                    required
                    placeholder="@creator"
                    maxLength={41}
                    value={handle}
                    onChange={(e) => type(e.target.value)}
                  />
                </label>
                <Button tone="lime" type="submit">
                  Analyze and follow
                </Button>
              </Fields>
            </form>
          </Block>
        </Stack>
        <Block>
          <Stack>
            <h2>Following · {data.competitors.length}</h2>
            {!data.competitors.length && <p>Add a public channel to begin.</p>}
            {data.competitors.map((c) => (
              <Stack key={c.id}>
                <a
                  href={"https://www.youtube.com/channel/" + c.externalId}
                  target="_blank"
                  rel="noreferrer"
                >
                  {report?.externalId === c.externalId
                    ? report.title
                    : c.externalId}{" "}
                  <ExternalLink size={13} />
                </a>
                <Row>
                  <Chip onClick={() => analyze(c.externalId)}>
                    Refresh report
                  </Chip>
                  <Chip
                    onClick={() =>
                      run(async () => {
                        await request(id + "/competitors/" + c.id, "DELETE");
                        if (report?.externalId === c.externalId) set(undefined);
                      })
                    }
                  >
                    Remove
                  </Chip>
                </Row>
              </Stack>
            ))}
          </Stack>
        </Block>
      </Split>
      {report && (
        <Block>
          <Stack>
            <Spread>
              <h2>{report.title}</h2>
              <Pill>
                {report.clips.length} public videos · Latest 20 playlist entries
              </Pill>
            </Spread>
            <p>
              Repeated title terms compared with {report.own} synced uploads. A
              missing term is a research lead. It does not establish demand.
            </p>
            <Grid>
              {report.terms.map((t) => (
                <details key={t.term}>
                  <summary>
                    {t.term} · {t.ids.length} videos ·{" "}
                    {!report.own
                      ? "No baseline"
                      : t.shared
                      ? "Shared"
                      : "Missing from your titles"}
                  </summary>
                  {report.clips
                    .filter((v) => t.ids.includes(v.id))
                    .map((v) => (
                      <p key={v.id}>{v.title}</p>
                    ))}
                </details>
              ))}
            </Grid>
            {!report.terms.length && <p>No recurring terms found.</p>}
            {report.clips.map((v) => (
              <div key={v.id}>
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={
                    "https://www.youtube.com/watch?v=" +
                    encodeURIComponent(v.id)
                  }
                >
                  {v.title} ↗
                </a>
                <p>
                  {v.date.slice(0, 10)} · {v.viewCount ?? "—"} views ·{" "}
                  {v.likeCount ?? "—"} likes · {v.commentCount ?? "—"} comments
                </p>
              </div>
            ))}
          </Stack>
        </Block>
      )}
    </Stack>
  );
}
function Schedule({ data, patch, open }: Tools) {
  const [date, select] = useState(localDay(new Date())),
    [pid, pick] = useState("");
  const projects = data.projects.filter((p) => p.stage !== "Rejected");
  const chosen = projects.find((p) => p.id === pid) ?? projects[0];
  const month = new Date(date + "T12:00"),
    year = month.getFullYear(),
    n = month.getMonth();
  const entries = projects
    .filter((p) => p.planned)
    .sort((a, b) => a.planned!.localeCompare(b.planned!));
  const daily = entries.filter((p) => p.planned === date);
  return (
    <Stack>
      <Split>
        <Block>
          <Spread>
            <Button
              aria-label="Previous month"
              onClick={() => select(localDay(new Date(year, n - 1, 1)))}
            >
              <ChevronLeft />
            </Button>
            <h3>
              {month.toLocaleDateString("en", {
                month: "long",
                year: "numeric",
              })}
            </h3>
            <Button
              aria-label="Next month"
              onClick={() => select(localDay(new Date(year, n + 1, 1)))}
            >
              <ChevronRight />
            </Button>
          </Spread>
          <Month>
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
              <small key={d}>{d}</small>
            ))}
            {Array.from(
              { length: (new Date(year, n, 1).getDay() + 6) % 7 },
              (_, i) => (
                <div key={"blank" + i} />
              )
            )}
            {Array.from(
              { length: new Date(year, n + 1, 0).getDate() },
              (_, i) => {
                const day = localDay(new Date(year, n, i + 1)),
                  total = entries.filter((p) => p.planned === day).length;
                return (
                  <button
                    key={day}
                    aria-label={day + " · " + total + " plans"}
                    aria-pressed={day === date}
                    aria-current={
                      day === localDay(new Date()) ? "date" : undefined
                    }
                    onClick={() => select(day)}
                  >
                    {i + 1}
                    {total > 0 && <b> •</b>}
                  </button>
                );
              }
            )}
          </Month>
        </Block>
        <Stack>
          <Art caption="Production day" title={date} index={1}>
            <p>{daily.length} planned · No automatic publishing</p>
          </Art>
          <Block>
            <Fields>
              {chosen ? (
                <>
                  <label>
                    Project
                    <select
                      value={chosen.id}
                      onChange={(e) => pick(e.target.value)}
                    >
                      {projects.map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Production date
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => {
                        if (e.target.value) select(e.target.value);
                      }}
                    />
                  </label>
                  <Button
                    tone="lime"
                    onClick={() => patch(chosen, { planned: date })}
                  >
                    {chosen.planned
                      ? "Move to selected day"
                      : "Plan for selected day"}
                  </Button>
                </>
              ) : (
                <Go href="/ideas">Create an idea</Go>
              )}
              {daily.map((p) => (
                <Chip key={p.id} onClick={() => open(p)}>
                  {p.title}
                </Chip>
              ))}
            </Fields>
          </Block>
        </Stack>
      </Split>
      <Block>
        <Stack>
          <h2>Production schedule</h2>
          {!entries.length && <p>Choose a project and a day to begin.</p>}
          {entries.map((p) => (
            <Stack key={p.id}>
              <Spread>
                <h3>{p.title}</h3>
                <Pill>
                  {p.stage} · {p.planned}
                </Pill>
              </Spread>
              <Row>
                <Chip
                  onClick={() => {
                    pick(p.id);
                    select(p.planned!);
                  }}
                >
                  Reschedule
                </Chip>
                <Chip onClick={() => open(p)}>Open script</Chip>
                <Chip
                  onClick={() =>
                    patch(p, {
                      stage: p.stage === "Recorded" ? "Approved" : "Recorded",
                    })
                  }
                >
                  {p.stage === "Recorded"
                    ? "Return to planning"
                    : "Mark recorded"}
                </Chip>
                <Chip onClick={() => patch(p, { planned: null })}>
                  Remove date
                </Chip>
              </Row>
            </Stack>
          ))}
        </Stack>
      </Block>
    </Stack>
  );
}
