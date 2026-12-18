"use client";
import { useEffect, useState, useRef } from "react";
import styled from "styled-components";
import { Play, Upload, Download } from "lucide-react";
import { Button, Row } from "../ui";
import {
  Steps,
  Split,
  Stack,
  Spread,
  Art,
  Card,
  Go,
  Fields,
  Pill,
  Chip,
} from "./system";
import { Workflow } from "./workflow";
import { Media } from "./media";
import { useStudio } from "./model";

function Note() {
  return (
    <small>
      Drafts stay in this browser tab. Export a copy before closing.
    </small>
  );
}
function download(url: string, name: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
}
export function Script() {
  return <Workflow page="scripts" fallback={<DemoScript />} />;
}
function DemoScript() {
  const {
    state: { draft: d },
    edit,
  } = useStudio();
  const words = d.script.match(/\S+/g)?.length || 0;
  return (
    <Split>
      <Card>
        <Fields>
          <label>
            Video title
            <input
              placeholder="Give your project a title"
              maxLength={100}
              value={d.title}
              onChange={(e) => edit({ title: e.target.value })}
            />
          </label>
          <label>
            Script
            <textarea
              aria-label="Script"
              rows={15}
              value={d.script}
              placeholder="Start with your opening line…"
              onChange={(e) => edit({ script: e.target.value })}
            />
          </label>
          <Note />
          <Row>
            <Button
              disabled={!words || d.versions.at(-1) === d.script}
              onClick={() => edit({ versions: [...d.versions, d.script] })}
            >
              Save version
            </Button>
            <Button
              disabled={!words}
              onClick={() =>
                download(
                  "data:text/plain;charset=utf-8," +
                    encodeURIComponent(d.script),
                  "script.txt"
                )
              }
            >
              <Download size={16} />
              Export
            </Button>
            <Go href="/thumbnails" tone="lime">
              Design thumbnail
            </Go>
          </Row>
        </Fields>
      </Card>
      <Stack>
        <Art caption="Script length" index={1} title={words + " words"}>
          <p>{Math.ceil((words * 60) / 145)} sec at 145 words/min</p>
        </Art>
        <Steps />
        <Card>
          <h2>Saved versions</h2>
          {d.versions.length === 0 ? (
            <p>Save your first version to compare edits.</p>
          ) : (
            d.versions.map((v, i) => (
              <details key={i}>
                <summary>Version {i + 1}</summary>
                <p style={{ whiteSpace: "pre-line" }}>{v}</p>
                <Chip onClick={() => edit({ script: v })}>Restore</Chip>
              </details>
            ))
          )}
        </Card>
      </Stack>
    </Split>
  );
}
const Canvas = styled.canvas`
  display: block;
  width: 100%;
  border-radius: 16px;
  background: #16121a;
  aspect-ratio: 16/9;
`;
function draw(canvas: HTMLCanvasElement, text: string, color: string) {
  const c = canvas.getContext("2d");
  if (!c) return;
  const glow = c.createRadialGradient(1030, 250, 10, 940, 280, 920);
  glow.addColorStop(0, color);
  glow.addColorStop(1, "#100f1b");
  c.fillStyle = glow;
  c.fillRect(0, 0, 1280, 720);
  c.strokeStyle = "#ffffff70";
  c.lineWidth = 2;
  for (let i = 0; i < 44; i++) {
    c.beginPath();
    c.ellipse(1030, 285, 305, 144, i * 0.07, 0, Math.PI * 2);
    c.stroke();
  }
  c.fillStyle = "white";
  c.shadowColor = "#0009";
  c.shadowBlur = 12;
  let size = 118,
    lines: string[] = [];
  do {
    c.font = "800 " + size + 'px "Geist Variable", sans-serif';
    lines = [""];
    for (const word of text.split(/\s+/)) {
      const next = (lines.at(-1) + " " + word).trim();
      if (c.measureText(next).width > 830 && lines.at(-1)) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    if (lines.length * size <= 570) break;
    size -= 6;
  } while (size > 35);
  lines.forEach((line, i) =>
    c.fillText(
      line,
      72,
      360 + (i - (lines.length - 1) / 2) * size + size * 0.32,
      870
    )
  );
}
function Cover({ exportable = false }: { exportable?: boolean }) {
  const {
      state: { draft: d },
    } = useStudio(),
    ref = useRef<HTMLCanvasElement>(null);
  const text = d.caption || d.title || "YOUR NEXT VIDEO";
  useEffect(() => {
    let active = true;
    const paint = () => {
      if (active && ref.current) draw(ref.current, text, d.color);
    };
    paint();
    document.fonts.ready.then(paint);
    return () => {
      active = false;
    };
  }, [text, d.color]);
  return (
    <Stack>
      <Canvas ref={ref} aria-label={text} width={1280} height={720} />
      {exportable && (
        <Spread>
          <small>1280 × 720 · 16:9</small>
          <Button
            onClick={() =>
              download(ref.current!.toDataURL("image/png"), "thumbnail.png")
            }
          >
            <Download size={16} />
            Export PNG
          </Button>
        </Spread>
      )}
    </Stack>
  );
}
const Swatch = styled.button`
  height: 36px;
  width: 36px;
  border-radius: 50%;
  border: 2px solid transparent;
  &[aria-pressed="true"] {
    outline: 2px solid white;
    outline-offset: 3px;
  }
`;
export function Thumbnails() {
  return <Media page="thumbnail" fallback={<PreviewThumbnails />} />;
}
function PreviewThumbnails() {
  const {
    state: { draft: d },
    edit,
  } = useStudio();
  return (
    <Split>
      <Card>
        <Stack>
          <h2>Thumbnail preview</h2>
          <Cover exportable />
          <Note />
        </Stack>
      </Card>
      <Stack>
        <Card>
          <Fields>
            <label>
              Headline
              <input
                value={d.caption}
                placeholder={d.title || "Choose a short headline"}
                maxLength={80}
                onChange={(e) => edit({ caption: e.target.value })}
              />
            </label>
            <label>
              Highlight
              <input
                type="color"
                value={d.color}
                onChange={(e) => edit({ color: e.target.value })}
              />
            </label>
            <Row>
              {["#7349db", "#dd6338", "#218765", "#2c63de", "#d72b64"].map(
                (c) => (
                  <Swatch
                    key={c}
                    aria-label={"Set color " + c}
                    aria-pressed={d.color === c}
                    style={{ background: c }}
                    onClick={() => edit({ color: c })}
                  />
                )
              )}
            </Row>
            <Go href="/video-studio" tone="lime">
              Preview footage
            </Go>
          </Fields>
        </Card>
        <Steps />
      </Stack>
    </Split>
  );
}
const Drop = styled.label`
  display: grid;
  place-content: center;
  justify-items: center;
  text-align: center;
  gap: 13px;
  position: relative;
  padding: 28px;
  min-height: 320px;
  border-radius: 18px;
  border: 1px dashed #697c49;
  background: radial-gradient(ellipse, #293322, #0c100c);
  svg {
    color: var(--lime);
  }
  input {
    position: absolute;
    inset: 0;
    opacity: 0;
    width: 100%;
    height: 100%;
    cursor: pointer;
  }
  &:focus-within {
    outline: 2px solid var(--mint);
  }
`;
export function Video() {
  return <Media page="video" fallback={<PreviewVideo />} />;
}
function PreviewVideo() {
  const [url, setURL] = useState(""),
    [meta, setMeta] = useState(""),
    [error, fail] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url]
  );
  return (
    <Split>
      <Card>
        <Stack>
          {url && (
            <video
              style={{ width: "100%", maxHeight: 460, borderRadius: 14 }}
              src={url}
              controls
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                setMeta(
                  v.videoWidth +
                    " × " +
                    v.videoHeight +
                    " · " +
                    Math.floor(v.duration) +
                    "s"
                );
              }}
              onError={() => {
                fail(
                  "This video cannot be played in this browser. Choose another clip."
                );
                setURL("");
              }}
            />
          )}
          <Drop style={url ? { minHeight: 100 } : undefined}>
            <Upload />
            <h3>{url ? "Replace video" : "Drop footage or choose a video"}</h3>
            <small>Local playback only · nothing is uploaded</small>
            <input
              aria-label="Choose video"
              type="file"
              accept="video/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setMeta("");
                fail("");
                setURL(URL.createObjectURL(f));
                e.target.value = "";
              }}
            />
          </Drop>
          {error && <p role="alert">{error}</p>}
          <Row>
            <Go href="/calendar">Plan date</Go>
            <Go href="/publishing" tone="lime">
              Review publishing
            </Go>
          </Row>
        </Stack>
      </Card>
      <Stack>
        <Art caption="Clip details" title={meta || "Local preview"}>
          <p>The clip is released when you leave this page.</p>
        </Art>
        <Steps />
      </Stack>
    </Split>
  );
}
export function Publishing() {
  return <Media page="publish" fallback={<PreviewPublishing />} />;
}
function PreviewPublishing() {
  const {
      state: { draft: d },
      user,
      edit,
    } = useStudio(),
    [checked, set] = useState(false);
  return (
    <Split>
      <Card>
        <Stack>
          <h2>Review draft</h2>
          <Fields>
            <label>
              Title
              <input
                maxLength={100}
                value={d.title}
                onChange={(e) => edit({ title: e.target.value })}
              />
            </label>
            <label>
              Description
              <textarea
                rows={7}
                value={d.description}
                onChange={(e) => edit({ description: e.target.value })}
              />
            </label>
            <label>
              Visibility
              <select
                value={d.privacy}
                onChange={(e) => edit({ privacy: e.target.value })}
              >
                {["Private", "Unlisted", "Public"].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
          </Fields>
          <p>Preview only. No video will be sent to YouTube.</p>
          <label>
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => set(e.target.checked)}
            />{" "}
            I reviewed this draft
          </label>
          <Button
            tone="lime"
            disabled={!d.title.trim() || !checked || d.approved}
            onClick={() => {
              edit({ approved: true });
              set(false);
            }}
          >
            {d.approved ? "Approved locally" : "Approve preview"}
          </Button>
          <Note />
        </Stack>
      </Card>
      <Stack>
        <Card>
          <Stack>
            <Row>
              <Play color="#ff3050" fill="#ff3050" size={20} />
              <h2>Watch page preview</h2>
            </Row>
            <Cover />
            <h3>{d.title || "Untitled video"}</h3>
            <Spread>
              <b>{user.name}</b>
              <Pill>{d.privacy}</Pill>
            </Spread>
            <p style={{ whiteSpace: "pre-wrap" }}>
              {d.description || "Your description will appear here."}
            </p>
          </Stack>
        </Card>
        <Steps />
      </Stack>
    </Split>
  );
}
