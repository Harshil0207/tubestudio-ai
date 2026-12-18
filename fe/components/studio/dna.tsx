"use client";
import { useState, useEffect, type FormEvent } from "react";
import { Fingerprint, KeyRound, ArrowUpRight } from "lucide-react";
import styled from "styled-components";
import { useStudio } from "./model";
import { api } from "../api";
import { Button, Row } from "../ui";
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
} from "./system";

const providers = {
  openai: "OpenAI",
  claude: "Anthropic · Claude",
  gemini: "Google · Gemini",
};
type Vendor = keyof typeof providers;
type Provider = { provider: Vendor; model: string };
type Config = { provider: Provider | null };
const labels = {
  niche: ["Channel niche", "Beginner web development"],
  audience: ["Target audience", "Students building a first app"],
  language: ["Spoken language", "English"],
  goal: ["Creator goal", "Help viewers ship a project"],
  format: ["Preferred format", "Screen recording"],
  tone: ["Tone of voice", "Friendly and practical"],
} as const;
type Preferences = Record<keyof typeof labels, string>;
type Group = { label: string; ids: string[] };
type Analysis = Provider & {
  created: string;
  insight?: { theme: string; gap: string; sources: number[] } | null;
  result: { positioning: string; experiment: string; measure: string };
};
type DNA = Config & {
  preferences: Preferences;
  custom: boolean;
  history: {
    latest: string | null;
    gap: number | null;
    dated: number;
    eligible: number;
    comparisons: {
      label: string;
      selected: string[];
      others: string[];
      topicMedian: number;
      otherMedian: number;
    }[];
  };
  syncedAt: string | null;
  status: string;
  videos: { publishedAt?: string; id: string; title: string; views?: string }[];
  evidence: { terms: Group[]; formats: Group[]; medianSeconds: number | null };
  analysis: Analysis | null;
  fingerprint: string;
};
async function call<T>(
  path: string,
  method = "GET",
  body?: object,
  retry = true
): Promise<T> {
  const response = await fetch("/api/v1/intelligence/" + path, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 401 && retry) {
    await api("me");
    return call(path, method, body, false);
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw Error(
      response.status === 404
        ? "Intelligence unavailable. Restart the updated backend and refresh."
        : error?.message || "Request failed. Please retry."
    );
  }
  return response.json();
}
function useRecord<T>(path: string) {
  const [value, set] = useState<T>(),
    [error, fail] = useState(""),
    [revision, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    call<T>(path)
      .then((v) => {
        if (active) {
          set(v);
          fail("");
        }
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, revision]);
  return { value, set, error, fail, reload: () => refresh((n) => n + 1) };
}
const Panel = styled(Card)`
  overflow-wrap: anywhere;
  h2 svg,
  h3 svg {
    vertical-align: middle;
    color: var(--lime);
    margin-right: 8px;
  }
  summary {
    cursor: pointer;
    line-height: 1.6;
  }
  details {
    padding: 12px 0;
    border-bottom: 1px solid #ffffff14;
  }
  details a {
    display: block;
    margin: 10px 0;
    color: var(--lime);
  }
  progress {
    width: 100%;
    height: 7px;
    accent-color: var(--lime);
  }
  [role="alert"] {
    color: #ffaaa2;
  }
`;
export function ProviderSettings() {
  const { value, set, error, fail, reload } = useRecord<Config>("provider");
  const [busy, wait] = useState(false),
    [message, tell] = useState("");
  async function change(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    if (
      !e &&
      !confirm(
        "Remove the saved key from this account? Existing insights will stay available."
      )
    )
      return;
    const form = e?.currentTarget;
    if (
      form &&
      value?.provider &&
      !confirm(
        "Replace the active provider and key for all channels on this account?"
      )
    )
      return;
    wait(true);
    fail("");
    tell("");
    try {
      const data = form ? Object.fromEntries(new FormData(form)) : undefined;
      if (form) (form.elements.namedItem("key") as HTMLInputElement).value = "";
      set(await call<Config>("provider", form ? "PUT" : "DELETE", data));
      tell(
        form
          ? "Saved securely. The first analysis will check your key."
          : "Key removed from TubeStudio."
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Panel id="ai-provider">
      <Stack>
        <Spread>
          <h2>
            <KeyRound size={19} />
            AI provider
          </h2>
          <Pill>Optional · This account</Pill>
        </Spread>
        {error && <p role="alert">{error}</p>}
        {!value ? (
          error ? (
            <Button onClick={reload}>Retry</Button>
          ) : (
            <p>Loading settings…</p>
          )
        ) : (
          <>
            {value.provider ? (
              <ListRow>
                {providers[value.provider.provider]} · {value.provider.model}
                <Button disabled={busy} onClick={() => change()}>
                  Remove key
                </Button>
              </ListRow>
            ) : (
              <p>
                Channel DNA works without a key. Add one for optional AI
                coaching across your channels.
              </p>
            )}
            <form
              onSubmit={change}
              autoComplete="off"
              key={JSON.stringify(value)}
            >
              <Fields>
                <Grid>
                  <label>
                    Provider
                    <select
                      name="provider"
                      defaultValue={value.provider?.provider || "openai"}
                    >
                      {Object.entries(providers).map(([id, title]) => (
                        <option key={id} value={id}>
                          {title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Model ID
                    <input
                      name="model"
                      required
                      maxLength={100}
                      defaultValue={value.provider?.model}
                      placeholder="Model ID from your provider"
                    />
                  </label>
                </Grid>
                <label>
                  API key
                  <input
                    type="password"
                    name="key"
                    required
                    minLength={12}
                    maxLength={512}
                    autoComplete="new-password"
                    placeholder="Enter a new key"
                  />
                </label>
                <p>
                  Encrypted on the server. Saving makes no provider request.
                  Your provider may charge you when you run analysis.
                </p>
                <Row>
                  <Button disabled={busy} tone="lime" type="submit">
                    {busy
                      ? "Saving…"
                      : value.provider
                      ? "Replace key"
                      : "Save key"}
                  </Button>
                  <Action href="/channel">Channel DNA</Action>
                </Row>
              </Fields>
            </form>
            {message && <p role="status">{message}</p>}
          </>
        )}
      </Stack>
    </Panel>
  );
}
const Comparison = styled.div`
  display: grid;
  gap: 12px;
  padding: 16px 0;
  border-top: 1px solid #ffffff18;
  meter {
    display: block;
    width: 100%;
    height: 12px;
    appearance: none;
    background: #ffffff10;
    border: none;
    border-radius: 10px;
    overflow: hidden;
  }
  meter::-webkit-meter-bar {
    background: transparent;
    border: none;
  }
  meter::-webkit-meter-optimum-value {
    background: var(--bar, var(--lime));
  }
  meter::-moz-meter-bar {
    background: var(--bar, var(--lime));
  }
  div + div meter {
    --bar: #9bbafa;
  }
`;
function Sources({ videos, ids }: { videos: DNA["videos"]; ids: string[] }) {
  return (
    <>
      {videos
        .filter((v) => ids.includes(v.id))
        .map((v) => (
          <a
            key={v.id}
            rel="noreferrer"
            target="_blank"
            href={"https://www.youtube.com/watch?v=" + encodeURIComponent(v.id)}
          >
            {v.title} <ArrowUpRight size={14} />
            <br />
            <small>
              {v.publishedAt?.slice(0, 10)} ·{" "}
              {v.views == null
                ? "Views unavailable"
                : Number(v.views).toLocaleString() + " views"}
            </small>
          </a>
        ))}
    </>
  );
}
function Findings({ data, dirty }: { data: DNA; dirty: boolean }) {
  const { start } = useStudio();
  const { history: h, videos, preferences: p } = data;
  if (!h) return <Panel>Restart the backend to enable channel insights.</Panel>;
  const ready = p.niche && p.audience;
  if (!videos.length) {
    const title = p.niche + " for " + p.audience + " · First steps";
    const brief = [
      p.goal
        ? "Today we’ll work toward this goal — " + p.goal
        : "What is the first thing to try in " + p.niche + "?",
      "Show one small result for " +
        p.audience +
        " before explaining the steps.",
      p.format && "Format — " + p.format,
      p.tone && "Tone — " + p.tone,
      p.language && "Language — " + p.language,
    ]
      .filter(Boolean)
      .join("\n");
    return (
      <Panel>
        <Stack>
          <Spread>
            <h2>First video brief</h2>
            <Pill>Based on saved preferences</Pill>
          </Spread>
          {!ready ? (
            <p>
              Save a niche and audience below to create a starter brief. With no
              uploads yet, there’s no performance history to compare.
            </p>
          ) : (
            <>
              <h3>{title}</h3>
              <p style={{ whiteSpace: "pre-line" }}>{brief}</p>
              <Row>
                <Button
                  tone="lime"
                  disabled={dirty}
                  onClick={() => start(title, brief)}
                >
                  Start script
                </Button>
                {dirty && <small>Save your edits to update this brief.</small>}
              </Row>
            </>
          )}
        </Stack>
      </Panel>
    );
  }
  return (
    <Panel>
      <Stack>
        <Spread>
          <h2>Channel intelligence</h2>
          <Pill>Local analysis · {videos.length} uploads</Pill>
        </Spread>
        <Grid>
          <ListRow>
            Last published <b>{h.latest ?? "Unknown"}</b>
          </ListRow>
          <ListRow>
            Median gap{" "}
            <b>{h.gap === null ? "Need 3 dates" : h.gap + " days"}</b>
          </ListRow>
        </Grid>
        <h3>Topic and format comparisons</h3>
        <p>
          {h.eligible} uploads have a date and view count. Each comparison uses
          the latest qualifying 28-day publication window. Lifetime views can
          vary with age, format and other factors.
        </p>
        {!h.comparisons.length ? (
          <p>
            To compare medians, we need two uploads sharing a title term or
            format and three others in the same window.
          </p>
        ) : (
          <Grid>
            {h.comparisons.map((c) => (
              <Comparison key={c.label}>
                <Spread>
                  <h3>{c.label}</h3>
                  <Pill>Exploratory</Pill>
                </Spread>
                {(
                  [
                    ["Matching", c.topicMedian, c.selected],
                    ["Other", c.otherMedian, c.others],
                  ] as const
                ).map(([label, n, ids]) => (
                  <div key={label}>
                    <Spread>
                      <small>
                        {label} · {ids.length} videos
                      </small>
                      <b>{n.toLocaleString()} median views</b>
                    </Spread>
                    <meter
                      aria-label={c.label + " " + label + " median views"}
                      min={0}
                      max={Math.max(1, c.otherMedian, c.topicMedian)}
                      value={n}
                    />
                    <details>
                      <summary>View {label.toLowerCase()} uploads</summary>
                      <Sources videos={videos} ids={ids} />
                    </details>
                  </div>
                ))}
                <p>
                  {c.topicMedian > c.otherMedian
                    ? "Try one follow-up in the same format and compare results after equal time."
                    : c.topicMedian < c.otherMedian
                    ? "Review differences in format and age before changing the topic."
                    : "The medians match. Try a different opening and measure retention."}
                </p>
              </Comparison>
            ))}
          </Grid>
        )}
      </Stack>
    </Panel>
  );
}

export function ChannelDNA({ id, title }: { id: string; title: string }) {
  const { start } = useStudio();
  const { value: d, error, fail, set, reload } = useRecord<DNA>(id + "/dna");
  const [busy, wait] = useState(""),
    [dirty, mark] = useState(false),
    [message, tell] = useState("");
  if (!d)
    return (
      <Card>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Button onClick={reload}>Retry</Button>
          </>
        ) : (
          <p role="status">Reading channel history…</p>
        )}
      </Card>
    );
  const { preferences, provider, analysis, videos, evidence } = d;
  const count = Object.values(preferences).filter(Boolean).length;
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    wait("profile");
    fail("");
    tell("");
    try {
      await call(
        id + "/dna",
        "PUT",
        Object.fromEntries(new FormData(e.currentTarget))
      );
      set(await call<DNA>(id + "/dna"));
      mark(false);
      tell("Channel profile saved.");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait("");
    }
  }
  async function run() {
    if (
      !d ||
      !provider ||
      !confirm(
        "Send the six profile fields and " +
          Math.min(videos.length, 20) +
          " video titles to " +
          providers[provider.provider] +
          " using " +
          provider.model +
          "? Private titles may be included. Provider charges may apply."
      )
    )
      return;
    wait("analysis");
    fail("");
    tell("");
    try {
      const analysis = await call<Analysis>(id + "/analyse", "POST", {
        confirmed: true,
        ...provider,
        fingerprint: d.fingerprint,
      });
      set({ ...d, analysis });
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait("");
    }
  }
  return (
    <Stack>
      <Art caption="Channel DNA" title={title} index={2}>
        <p>
          {videos.length
            ? videos.length +
              " synced uploads · Title patterns and creator preferences"
            : "Start with your audience and the promise of your first video."}
        </p>
        <Row>
          <Go href="/connect">Manage channel</Go>
          <Button disabled={!!busy || dirty} onClick={reload}>
            Refresh local insights
          </Button>
        </Row>
      </Art>
      <small role="status">
        {d.syncedAt
          ? "Source sync · " + new Date(d.syncedAt).toLocaleString()
          : "No completed sync"}{" "}
        · {d.status}
      </small>
      {d.syncedAt || videos.length ? (
        <Findings data={d} dirty={dirty} />
      ) : (
        <Panel>Complete a YouTube sync to unlock upload analysis.</Panel>
      )}
      {error && (
        <Panel>
          <p role="alert">{error}</p>
        </Panel>
      )}
      <Split>
        <Stack>
          <Panel>
            <Stack>
              <Spread>
                <h2>
                  <Fingerprint size={21} />
                  Creator profile
                </h2>
                <Pill>
                  {d.custom ? "Channel preferences" : "From your account"} ·{" "}
                  {count}/6
                </Pill>
              </Spread>
              <progress
                aria-label="Saved profile fields"
                value={count}
                max="6"
              />
              <form
                key={JSON.stringify(preferences)}
                onSubmit={save}
                onChange={() => {
                  mark(true);
                  tell("");
                }}
              >
                <Fields>
                  <Grid>
                    {(Object.keys(labels) as (keyof Preferences)[]).map((k) => (
                      <label key={k}>
                        {labels[k][0]}
                        <input
                          disabled={!!busy}
                          name={k}
                          defaultValue={preferences[k]}
                          maxLength={160}
                          placeholder={labels[k][1]}
                        />
                      </label>
                    ))}
                  </Grid>
                  <p>
                    Saving applies to this channel and clears the previous AI
                    suggestion.
                  </p>
                  <Row>
                    <Button type="submit" tone="lime" disabled={!!busy}>
                      {busy === "profile" ? "Saving…" : "Save channel profile"}
                    </Button>
                    {message && <span role="status">{message}</span>}
                  </Row>
                </Fields>
              </form>
            </Stack>
          </Panel>
          <Panel>
            <Stack>
              <Spread>
                <h2>AI coaching</h2>
                <Action href="/settings#ai-provider">
                  {provider
                    ? providers[provider.provider] + " · " + provider.model
                    : "Add a key"}
                </Action>
              </Spread>
              {analysis && (
                <>
                  <small>
                    {providers[analysis.provider]} · {analysis.model} ·{" "}
                    {new Date(analysis.created).toLocaleDateString()} · AI
                    suggestion
                  </small>
                  <>
                    {analysis.insight && (
                      <>
                        <h3>Possible theme</h3>
                        <p>{analysis.insight.theme}</p>
                        <details>
                          <summary>Supporting titles</summary>
                          <Sources
                            videos={videos}
                            ids={analysis.insight.sources.map(
                              (n) => videos[n - 1]?.id
                            )}
                          />
                        </details>
                        <h3>Question to explore</h3>
                        <p>{analysis.insight.gap}</p>
                      </>
                    )}
                  </>
                  {Object.entries(analysis.result).map(([k, text]) => (
                    <div key={k}>
                      <h3>
                        {k === "positioning"
                          ? "Channel focus"
                          : k === "experiment"
                          ? "Next video"
                          : "What to measure"}
                      </h3>
                      <p>{text}</p>
                    </div>
                  ))}
                  <Button
                    disabled={dirty || !!busy}
                    onClick={() =>
                      start(
                        analysis.insight?.gap || analysis.result.positioning,
                        analysis.result.experiment
                      )
                    }
                  >
                    Use suggestion in Script Studio
                  </Button>
                </>
              )}
              {!provider ? (
                <p>
                  Optional. Connect your own provider in Settings to generate a
                  focus, a video experiment and a measurement plan. With
                  uploads, you also get a possible theme and a follow-up
                  question linked to source titles.
                </p>
              ) : dirty || !preferences.niche || !preferences.audience ? (
                <p>Save your niche and audience before requesting analysis.</p>
              ) : (
                <>
                  <details>
                    <summary>Review what will be shared</summary>
                    <p>
                      {Object.values(preferences).filter(Boolean).join(" · ")}
                    </p>
                    {videos.slice(0, 20).map((v) => (
                      <p key={v.id}>{v.title}</p>
                    ))}
                  </details>
                  <Button disabled={!!busy} onClick={run}>
                    {busy === "analysis"
                      ? "Analyzing…"
                      : analysis
                      ? "Refresh AI suggestion"
                      : "Analyze with AI"}
                  </Button>
                </>
              )}
            </Stack>
          </Panel>
        </Stack>
        <Stack>
          <Panel>
            <Stack>
              <h2>{videos.length ? "Upload patterns" : "First video plan"}</h2>
              {!videos.length ? (
                <>
                  <Pill>No synced uploads</Pill>
                  <p>
                    Choose a clear result you can show in the opening seconds.
                    Demonstrate the steps, then ask viewers which part they want
                    to see next.
                  </p>
                  <p>
                    After publishing, sync again. Three dated uploads unlock
                    cadence analysis.
                  </p>
                  <Go href="/connect">Sync channel</Go>
                </>
              ) : (
                <>
                  <p>
                    Title matches are tentative. View counts are lifetime totals
                    and depend on upload age.
                  </p>
                  {evidence.medianSeconds !== null && (
                    <ListRow>
                      Median length{" "}
                      <b>
                        {Math.floor(evidence.medianSeconds / 60)}m{" "}
                        {evidence.medianSeconds % 60}s
                      </b>
                    </ListRow>
                  )}
                  {!evidence.terms.length && (
                    <p>No repeated title terms yet.</p>
                  )}
                  {[...evidence.formats, ...evidence.terms].map((g) => (
                    <details key={g.label}>
                      <summary>
                        {g.label} · {g.ids.length} uploads
                      </summary>
                      {videos
                        .filter((v) => g.ids.includes(v.id))
                        .map((v) => (
                          <a
                            key={v.id}
                            href={
                              "https://www.youtube.com/watch?v=" +
                              encodeURIComponent(v.id)
                            }
                            target="_blank"
                            rel="noreferrer"
                          >
                            {v.title}{" "}
                            {v.views !== undefined
                              ? "· " +
                                Number(v.views).toLocaleString() +
                                " views"
                              : ""}
                            <ArrowUpRight size={14} />
                          </a>
                        ))}
                    </details>
                  ))}
                  <Go href="/videos">View source videos</Go>
                </>
              )}
            </Stack>
          </Panel>
        </Stack>
      </Split>
    </Stack>
  );
}
