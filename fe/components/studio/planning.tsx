"use client";
import { Month } from "./month";
import { Workflow } from "./workflow";
import { ChannelDNA } from "./dna";
import { useChannel } from "./youtube";
import { useState } from "react";
import styled from "styled-components";
import { ChevronLeft, ChevronRight, Bookmark } from "lucide-react";
import {
  Art,
  Card,
  Split,
  Stack,
  Spread,
  Go,
  Grid,
  Action,
  Chip,
  Fields,
  ListRow,
  Pill,
} from "./system";
import { Button, Row } from "../ui";
import { useStudio, ideas, uploads, localDay } from "./model";
import { Featured } from "./insights";
const Concept = styled(Card)`
  display: flex;
  flex-direction: column;
  gap: 14px;
  transition: transform 0.2s, border-color 0.2s;
  &:hover {
    transform: translateY(-3px);
    border-color: #505752;
  }
  h3 {
    font-size: 19px;
  }
  small {
    margin-top: auto;
  }
  summary {
    font-size: 14px;
    color: var(--mint);
  }
`;
export function Library({ discover = false }: { discover?: boolean }) {
  return (
    <Workflow
      page={discover ? "discover" : "ideas"}
      fallback={<DemoLibrary discover={discover} />}
    />
  );
}
function DemoLibrary({ discover = false }: { discover?: boolean }) {
  const { state, update, start } = useStudio(),
    [tab, filter] = useState(0);
  const list = ideas
    .map((_, i) => i)
    .filter((i) =>
      tab === 2
        ? state.rejected.includes(i)
        : !state.rejected.includes(i) && (tab === 0 || state.saved.includes(i))
    );
  function toggle(k: "saved" | "rejected", i: number) {
    const a = state[k];
    update({ [k]: a.includes(i) ? a.filter((n) => n !== i) : [...a, i] });
  }
  return (
    <Stack>
      {discover && !state.rejected.includes(0) && <Featured />}
      <Spread>
        <Row>
          {["All ideas", "Saved", "Rejected"].map((v, i) => (
            <Chip key={i} aria-pressed={tab === i} onClick={() => filter(i)}>
              {v}
            </Chip>
          ))}
        </Row>
        <Pill>Example briefs · No live generation</Pill>
      </Spread>
      <Grid>
        {list.map((i) => {
          const [title, topic, hook, v] = ideas[i];
          return (
            <Concept key={i}>
              <Art index={i} caption={"Concept 0" + (i + 1)} title={topic} />
              <h3>{title}</h3>
              <small>Long-form · 8–12 min</small>
              <details>
                <summary>Idea brief and evidence</summary>
                <p>{hook}</p>
                <p>
                  Sample reference — {uploads[v].title} ({uploads[v].views}K
                  views).
                </p>
                <p>
                  Compare the setup, time spent and results. Ask viewers what
                  they would try next.
                </p>
                {i === 0 && (
                  <small>
                    Example fit 92/100 = topic match 95 × 60% + feasibility 87.5
                    × 40%. No reach prediction.
                  </small>
                )}
              </details>
              <Row>
                {tab !== 2 && (
                  <>
                    <Button onClick={() => start(title, hook)} tone="lime">
                      Write script
                    </Button>
                    <Button
                      aria-label="Save idea"
                      aria-pressed={state.saved.includes(i)}
                      onClick={() => toggle("saved", i)}
                    >
                      <Bookmark
                        size={16}
                        fill={state.saved.includes(i) ? "currentColor" : "none"}
                      />
                    </Button>
                  </>
                )}
                <Chip onClick={() => toggle("rejected", i)}>
                  {tab === 2 ? "Restore" : "Reject"}
                </Chip>
              </Row>
            </Concept>
          );
        })}
      </Grid>
      {!list.length && (
        <Card>
          <p>No ideas here yet.</p>
          <Chip onClick={() => filter(0)}>Browse all</Chip>
        </Card>
      )}
    </Stack>
  );
}
export function Channel() {
  const { user } = useStudio();
  const { channel, data, error } = useChannel();
  if (!data) return <Card>{error || "Loading channel…"}</Card>;
  if (channel)
    return (
      <ChannelDNA key={channel.id} id={channel.id} title={channel.title} />
    );
  return (
    <Split>
      <Stack>
        <Art
          caption="Creator preferences"
          title={user.niche || "Choose your niche"}
        >
          <p>
            {user.language} · {user.audience || "Audience not set"}
          </p>
        </Art>
        <Card>
          <Spread>
            <h2>Channel DNA</h2>
            <Action href="/settings">Edit preferences</Action>
          </Spread>
          <p>
            Your stated preferences are saved to your profile. Automated topic
            and style analysis will require an authorized channel.
          </p>
          <Go href="/connect">Connection settings</Go>
        </Card>
      </Stack>
      <Card>
        <Pill>Sample analysis · TechFlow</Pill>
        <p>
          Hands-on technology experiments and software tutorials. Medium
          confidence.
        </p>
        {uploads.map((v) => (
          <ListRow key={v.title}>{v.title}</ListRow>
        ))}
        <Go href="/videos">Inspect sources</Go>
      </Card>
    </Split>
  );
}
export function Watchlist() {
  return <Workflow page={"competitors"} fallback={<DemoWatchlist />} />;
}
function DemoWatchlist() {
  const { state, update } = useStudio(),
    [value, set] = useState("");
  const handle = value.trim().replace(/^@/, "");
  const valid =
    /^[\p{L}\d._-]{2,40}$/u.test(handle) &&
    !state.watch.some((n) => n.toLowerCase() === handle.toLowerCase());
  return (
    <Split>
      <Stack>
        <Art
          index={2}
          caption="Competitor watchlist"
          title={state.watch.length + " channels"}
        >
          <p>Tab-only list · No data fetched</p>
        </Art>
        <Card>
          <h2>Public channels</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) {
                update({ watch: [...state.watch, handle] });
                set("");
              }
            }}
          >
            <Fields>
              <label>
                Channel handle
                <input
                  placeholder="@techflow"
                  value={value}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
              <Button tone="lime" disabled={!valid}>
                Add to watchlist
              </Button>
            </Fields>
          </form>
          {value && !valid && (
            <p>
              Use a unique handle with 2–40 letters, numbers, periods,
              underscores or dashes.
            </p>
          )}
          {state.watch.map((n) => (
            <ListRow key={n}>
              <b>@{n}</b>
              <Chip
                onClick={() =>
                  update({ watch: state.watch.filter((t) => t !== n) })
                }
              >
                Remove
              </Chip>
            </ListRow>
          ))}
        </Card>
      </Stack>
      <Card>
        <h2>Research prompts</h2>
        {[
          "Which formats repeat across uploads?",
          "What would your viewers ask next?",
          "Which questions are still unanswered?",
        ].map((q) => (
          <ListRow key={q}>{q}</ListRow>
        ))}
        <Go href="/discover">Discover ideas</Go>
      </Card>
    </Split>
  );
}
export function Calendar() {
  return <Workflow page={"calendar"} fallback={<DemoCalendar />} />;
}
function DemoCalendar() {
  const {
    state: { draft },
    edit,
  } = useStudio();
  const [month, change] = useState(() =>
    draft.date ? new Date(draft.date + "T12:00") : new Date()
  );
  const year = month.getFullYear(),
    n = month.getMonth(),
    first = new Date(year, n, 1),
    offset = (first.getDay() + 6) % 7;
  return (
    <Split>
      <Card>
        <Spread>
          <Button
            aria-label="Previous month"
            onClick={() => change(new Date(year, n - 1, 1))}
          >
            <ChevronLeft />
          </Button>
          <h3>
            {month.toLocaleString("en", { month: "long", year: "numeric" })}
          </h3>
          <Button
            aria-label="Next month"
            onClick={() => change(new Date(year, n + 1, 1))}
          >
            <ChevronRight />
          </Button>
        </Spread>
        <Month>
          {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((t) => (
            <small key={t}>{t}</small>
          ))}
          {Array.from({ length: offset }, (_, i) => (
            <div key={"blank" + i} />
          ))}
          {Array.from(
            { length: new Date(year, n + 1, 0).getDate() },
            (_, i) => {
              const date = localDay(new Date(year, n, i + 1));
              return (
                <button
                  key={date}
                  aria-pressed={date === draft.date}
                  aria-current={
                    date === localDay(new Date()) ? "date" : undefined
                  }
                  onClick={() => edit({ date })}
                >
                  {i + 1}
                </button>
              );
            }
          )}
        </Month>
      </Card>
      <Stack>
        <Art
          index={1}
          title={draft.date || "Choose a day"}
          caption="Production target"
        />
        <Card>
          <Fields>
            <label>
              Active draft
              <input
                value={draft.title}
                onChange={(e) => edit({ title: e.target.value })}
                maxLength={100}
              />
            </label>
            <label>
              Date
              <input
                type="date"
                value={draft.date}
                onChange={(e) => {
                  edit({ date: e.target.value });
                  if (e.target.value)
                    change(new Date(e.target.value + "T12:00"));
                }}
              />
            </label>
            <small>
              Planning only. Selecting a date does not schedule a YouTube
              upload.
            </small>
            <Go href="/scripts">Open script</Go>
          </Fields>
        </Card>
      </Stack>
    </Split>
  );
}
