"use client";
import { Live, useChannel } from "./youtube";
import { useState } from "react";
import styled from "styled-components";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { Button, Orbit, Row } from "../ui";
import {
  Card,
  Art,
  Action,
  Chip,
  Spread,
  Split,
  Stack,
  Grid,
  Go,
  colors,
  ListRow,
  Fields,
  Pill,
} from "./system";
import { uploads, useStudio, ideas } from "./model";
const Stats = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 15px;
  > div {
    border-radius: 19px;
    padding: 18px;
    color: #101613;
    position: relative;
  }
  strong {
    display: block;
    font-size: clamp(23px, 2.3vw, 36px);
    font-weight: 560;
    letter-spacing: -1.2px;
    margin: 9px 0;
  }
  small {
    color: #14201d;
    background: #ffffff66;
    padding: 3px 8px;
    border-radius: 15px;
  }
  svg {
    position: absolute;
    bottom: 15px;
    right: 6%;
    width: 45%;
    height: 35px;
  }
  @media (max-width: 1080px) {
    grid-template-columns: 1fr 1fr;
  }
  @media (max-width: 520px) {
    gap: 9px;
    > div {
      padding: 13px;
      font-size: 13px;
    }
    svg {
      height: 23px;
      width: 39%;
    }
  }
`;
const Graph = styled.svg`
  display: block;
  width: 100%;
  height: 177px;
  overflow: visible;
  margin-top: 8px;
  path {
    vector-effect: non-scaling-stroke;
  }
  @media (prefers-reduced-motion: no-preference) {
    .trace {
      stroke-dasharray: 1;
      animation: trace 0.65s ease-out;
    }
    @keyframes trace {
      from {
        stroke-dashoffset: 1;
      }
      to {
        stroke-dashoffset: 0;
      }
    }
  }
`;
const Pick = styled(Card)`
  background: linear-gradient(150deg, #222a15, #11170f);
  border-color: #343e24;
  > svg {
    width: 100%;
    height: 141px;
    stroke: var(--lime);
    stroke-width: 1.1;
    transform: rotate(-25deg) scale(1.01);
  }
  h2 {
    font-size: 24px;
    line-height: 1.12;
    position: relative;
  }
  p {
    font-size: 14px;
    margin-bottom: 15px;
  }
`;
const VideoCover = styled.div<{ $k: number }>`
  aspect-ratio: 16/9;
  position: relative;
  overflow: hidden;
  isolation: isolate;
  border-radius: 16px;
  display: flex;
  align-items: center;
  padding: 7%;
  background: radial-gradient(
    ellipse at 80% 55%,
    ${(p) => ["#9756ff", "#e98845", "#00b8be"][p.$k]},
    #110f1e 90%
  );
  strong {
    font-size: clamp(26px, 3.1vw, 56px);
    font-weight: 850;
    letter-spacing: -0.06em;
    line-height: 0.96;
    max-width: 52%;
  }
  span {
    position: absolute;
    bottom: 6%;
    right: 4%;
    background: #000b;
    padding: 3px 6px;
    border-radius: 5px;
    font-size: 12px;
  }
  > svg {
    width: 54%;
    right: 0;
    position: absolute;
    stroke: #fff;
    transition: transform 0.4s;
  }
`;
const VideoButton = styled.button`
  text-align: left;
  padding: 0;
  align-self: start;
  &:hover svg {
    transform: scale(1.1) rotate(8deg);
  }
  h3 {
    margin: 13px 0 5px;
    font-size: 17px;
  }
`;
const DayStrip = styled.div`
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 5px;
  margin: 18px 0;
  button {
    padding: 10px 1px;
  }
  small {
    display: block;
    margin-top: 4px;
    color: inherit;
    opacity: 0.8;
    font-size: 11px;
  }
`;
function series(seed: number, n: number) {
  return Array.from({ length: n }, (_, i) =>
    Math.round(
      45 +
        13 * Math.sin(i * 0.58 + seed) +
        10 * Math.cos(i * 0.85 + seed) +
        29 * Math.exp(-(((i - 18 - (seed % 7)) / 2) ** 2))
    )
  );
}
function path(data: number[]) {
  return data
    .map((v, i) =>
      i
        ? "C" +
          (i * 20 - 10) +
          " " +
          (100 - data[i - 1]) +
          " " +
          (i * 20 - 10) +
          " " +
          (100 - v) +
          " " +
          i * 20 +
          " " +
          (100 - v)
        : "M0 " + (100 - v)
    )
    .join(" ");
}
function Activity() {
  const [mode, setMode] = useState(0),
    [date, setDate] = useState(6);
  const points = series(mode * 8 + date, 37),
    d = path(points);
  const time = ["00:00", "06:00", "12:00", "18:00", "24:00"];
  return (
    <Card>
      <Spread>
        <h2>Channel activity</h2>
        <Row>
          {["Days", "Weeks", "Months"].map((v, i) => (
            <Chip key={v} aria-pressed={i === mode} onClick={() => setMode(i)}>
              {v}
            </Chip>
          ))}
        </Row>
      </Spread>
      <DayStrip>
        {Array.from({ length: 7 }, (_, i) => (
          <Chip key={i} aria-pressed={date === i} onClick={() => setDate(i)}>
            {mode === 2
              ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul"][i]
              : mode
              ? "W" + (i + 1)
              : i + 11}
            <small>
              {mode === 2
                ? "2026"
                : mode
                ? "Week"
                : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]}
            </small>
          </Chip>
        ))}
      </DayStrip>
      <Spread>
        <b>
          {(Math.max(...points) * [60, 400, 1500][mode]).toLocaleString(
            "en-US"
          )}{" "}
          peak views
        </b>
        <small>Selected / Previous</small>
      </Spread>
      <Graph
        key={mode + "-" + date}
        viewBox="0 0 720 100"
        preserveAspectRatio="none"
        role="img"
        aria-label="Sample views versus previous period"
      >
        <defs>
          <linearGradient id="lime" x2="0" y2="1">
            <stop stopColor="#dffe63" stopOpacity=".28" />
            <stop offset="1" stopColor="#dffe63" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path stroke="#ffffff14" d="M0 10H720 M0 40H720 M0 70H720 M0 99H720" />
        <path d={d + " L720 100 H0Z"} fill="url(#lime)" />
        <path
          d={path(series(mode * 8 + date - 1, 37))}
          stroke="var(--mint)"
          fill="none"
          strokeDasharray="5 7"
          strokeWidth="1.4"
        />
        <path
          className="trace"
          d={d}
          stroke="var(--lime)"
          fill="none"
          strokeWidth="2"
          pathLength={1}
        />
      </Graph>
      <Spread>
        {[time, ["Mon", "Wed", "Fri", "Sun"], ["01", "08", "15", "22", "End"]][
          mode
        ].map((t) => (
          <small key={t}>{t}</small>
        ))}
      </Spread>
    </Card>
  );
}
export function Featured() {
  const { state, update } = useStudio(),
    saved = state.saved.includes(0);
  return (
    <Pick>
      <Spread>
        <Row>
          <Sparkles color="var(--lime)" size={18} />
          AI pick of the day
        </Row>
        <Pill>92 / 100</Pill>
      </Spread>
      <Orbit />
      <h2>{ideas[0][0]}</h2>
      <p>
        Your sample AI tools video reached 128K views. Try a hands-on follow-up.
      </p>
      <Row>
        <Go href="/ideas" tone="lime">
          Explore
        </Go>
        <Button
          onClick={() =>
            update({
              saved: saved
                ? state.saved.filter((i) => i !== 0)
                : [...state.saved, 0],
            })
          }
        >
          {saved ? "Saved" : "Save idea"}
        </Button>
      </Row>
    </Pick>
  );
}
function Traffic() {
  return (
    <Card>
      <h2>Traffic sources</h2>
      {["Browse", "Suggested", "Search", "Other"].map((s, i) => (
        <div key={s} style={{ marginTop: 18 }}>
          <Spread>
            {s}
            <small>{[48, 26, 17, 9][i]}%</small>
          </Spread>
          <div style={{ background: "#282a29", borderRadius: 8, marginTop: 8 }}>
            <div
              style={{
                height: 7,
                borderRadius: 8,
                background: colors[i],
                width: [48, 26, 17, 9][i] + "%",
              }}
            />
          </div>
        </div>
      ))}
    </Card>
  );
}
function Project() {
  const {
    state: { draft, saved },
    user,
  } = useStudio();
  return (
    <Card>
      <Spread>
        <h2>Current project</h2>
        <Action href="/calendar">Calendar</Action>
      </Spread>
      <p>{draft.title || "No active draft"}</p>
      <ListRow>
        Channel niche<b>{user.niche || "Not set"}</b>
      </ListRow>
      <ListRow>
        Saved ideas<b>{saved.length}</b>
      </ListRow>
      <ListRow>
        Target date<b>{draft.date || "Unscheduled"}</b>
      </ListRow>
      <Row style={{ marginTop: 18 }}>
        <Go href="/scripts">
          {draft.title ? "Continue writing" : "New script"}
        </Go>
        <Action href="/settings">Edit profile</Action>
      </Row>
    </Card>
  );
}
export function Insights({ dashboard = false }: { dashboard?: boolean }) {
  const { state, update } = useStudio(),
    [week, setWeek] = useState(false);
  const { channel, data, error } = useChannel();
  if (channel) return <Live channel={channel} />;
  if (!data && !error) return <Card>Loading channel…</Card>;
  if (!state.sample)
    return (
      <Split>
        <Stack>
          <Art
            caption="YouTube · Disconnected"
            title="Your channel starts here"
          >
            <p>
              {error ||
                "Connect your YouTube channel or explore the sample workspace."}
            </p>
          </Art>
          <Card>
            <h2>Explore TechFlow</h2>
            <p>
              Preview a channel dashboard with sample uploads, activity and
              traffic sources. No YouTube access required.
            </p>
            <Row>
              <Button tone="lime" onClick={() => update({ sample: true })}>
                Show sample data
              </Button>
              <Go href="/connect">Connection settings</Go>
            </Row>
          </Card>
        </Stack>
        <Project />
      </Split>
    );
  return (
    <Stack>
      <Spread>
        <Row>
          <Pill>TechFlow · Sample data</Pill>
          <small>184,320 subscribers</small>
        </Row>
        <Row>
          <Chip onClick={() => setWeek(!week)}>
            Last {week ? 7 : 28} days ↕
          </Chip>
          <Chip onClick={() => update({ sample: false })}>Exit sample</Chip>
        </Row>
      </Spread>
      <Stats>
        {[
          "Total views",
          "Watch hours",
          "Net subscribers",
          "Impressions CTR",
        ].map((t, k) => (
          <div key={t} style={{ background: colors[k] }}>
            {t}
            <strong>
              {
                (week
                  ? ["326K", "15.2K", "+2.1K", "6.4%"]
                  : ["1.28M", "64.8K", "+8,429", "6.8%"])[k]
              }
            </strong>
            <small>
              ↗ {(week ? [7, 3, 11, 1] : [24.6, 18.2, 12.5, 4.2])[k]}%
            </small>
            <svg viewBox="0 0 100 45" preserveAspectRatio="none">
              <polyline
                points={series(k + (week ? 4 : 0), 70)
                  .map((p, i) => i * 1.45 + "," + (48 - p * 0.25 - i * 0.34))
                  .join(" ")}
                fill="none"
                stroke="#12201d"
              />
            </svg>
          </div>
        ))}
      </Stats>
      <Split>
        <Stack>
          <Activity />
          <Card>
            <Spread>
              <h2>Recent uploads</h2>
              <Action href="/videos">
                View videos <ArrowUpRight size={14} />
              </Action>
            </Spread>
            {uploads.map((v) => (
              <ListRow key={v.title}>
                <div>
                  {v.title}
                  <small>
                    {v.ctr}% CTR · {v.watch}% viewed
                  </small>
                </div>
                <b>{v.views}K</b>
              </ListRow>
            ))}
          </Card>
        </Stack>
        <Stack>
          {dashboard ? <Featured /> : <Traffic />}
          {dashboard ? (
            <Project />
          ) : (
            <Card>
              <h2>48-hour views</h2>
              <Graph viewBox="0 0 192 100" preserveAspectRatio="none">
                {series(1, 48).map((v, i) => (
                  <rect
                    key={i}
                    x={i * 4}
                    width="3"
                    y={100 - v}
                    height={v}
                    rx={1}
                    fill="var(--mint)"
                  />
                ))}
              </Graph>
            </Card>
          )}
        </Stack>
      </Split>
    </Stack>
  );
}
import { VideoLibrary } from "./video-library";

export function Videos() {
  const [q, search] = useState(""),
    [order, sort] = useState(0),
    [item, select] = useState<number | null>(null);
  const { channel, data } = useChannel();
  if (channel) return <VideoLibrary />;
  if (!data) return <Card>Checking channel…</Card>;
  const list = [0, 1, 2].filter((i) =>
    uploads[i].title.toLowerCase().includes(q.toLowerCase())
  );
  if (order === 1) list.reverse();
  if (order === 2)
    list.sort((a, b) => uploads[b].duration.localeCompare(uploads[a].duration));
  return (
    <Stack>
      <Spread>
        <Row>
          {["Latest", "Oldest", "Longest"].map((t, i) => (
            <Chip key={t} aria-pressed={order === i} onClick={() => sort(i)}>
              {t}
            </Chip>
          ))}
        </Row>
        <Fields>
          <input
            type="search"
            placeholder="Search sample videos"
            aria-label="Search videos"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              select(null);
            }}
          />
        </Fields>
      </Spread>
      <Grid>
        {list.map((i) => {
          const v = uploads[i];
          return (
            <VideoButton
              key={i}
              onClick={() => select(item === i ? null : i)}
              aria-expanded={item === i}
            >
              <VideoCover $k={i}>
                <strong>{v.topic}</strong>
                <Orbit variant={i} />
                <span>{v.duration}</span>
              </VideoCover>
              <h3>{v.title}</h3>
              <small>
                TechFlow · {v.views}K views · {2 + 4 * i} days ago
              </small>
            </VideoButton>
          );
        })}
      </Grid>
      {!list.length && <p>No matching videos.</p>}
      {item !== null && (
        <Card>
          <h2>{uploads[item].title}</h2>
          <ListRow>
            Click-through rate<b>{uploads[item].ctr}%</b>
          </ListRow>
          <ListRow>
            Average percentage viewed<b>{uploads[item].watch}%</b>
          </ListRow>
        </Card>
      )}
      <small>Sample uploads · Select a video to inspect its performance.</small>
    </Stack>
  );
}
