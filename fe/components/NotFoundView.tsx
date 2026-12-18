"use client";
import Link from "next/link";
import { useState } from "react";
import styled, { keyframes } from "styled-components";
import { m, LazyMotion, domAnimation, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowUpRight,
  Compass,
  Film,
  HelpCircle,
  LayoutDashboard,
  Lightbulb,
  Play,
  Scissors,
  ScrollText,
  Sparkles,
} from "lucide-react";
import { Button } from "./ui";

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
`;

const Shell = styled.div`
  margin: clamp(18px, 3.5vw, 44px) auto;
  max-width: 1120px;
`;

const StudioWindow = styled.section`
  border-radius: 26px;
  border: 1px solid #ffffff16;
  background:
    radial-gradient(700px 340px at 80% 0%, rgba(188, 235, 221, 0.08), transparent 65%),
    radial-gradient(560px 300px at 12% 100%, rgba(230, 16, 53, 0.1), transparent 65%),
    #101212;
  box-shadow: 0 30px 90px rgba(0, 0, 0, 0.55);
  overflow: hidden;
`;

const TopBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 14px 20px;
  border-bottom: 1px solid #ffffff10;
  background: #151717;
`;

const Lights = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  span {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #2b2e2d;
  }
  span:first-child {
    background: #ff5269;
  }
  span:nth-child(2) {
    background: #ffbf90;
  }
  span:nth-child(3) {
    background: #bcebdd;
  }
`;

const MetaBar = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  color: #9ba5a0;
  letter-spacing: 0.04em;
`;

const LiveBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(230, 16, 53, 0.14);
  border: 1px solid rgba(255, 82, 105, 0.35);
  color: #ff8c9b;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #ff5269;
    animation: ${pulse} 1.6s ease-in-out infinite;
  }
`;

const WorkspaceGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(290px, 1fr);
  gap: clamp(20px, 3vw, 36px);
  padding: clamp(22px, 3.2vw, 38px);
  align-items: center;

  @media (max-width: 860px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const Monitor = styled.div<{ $accent: string }>`
  position: relative;
  aspect-ratio: 16 / 10;
  border-radius: 20px;
  border: 1px solid #ffffff1a;
  background:
    linear-gradient(to right, rgba(255, 255, 255, 0.025) 1px, transparent 1px) 0 0 / 28px 28px,
    linear-gradient(to bottom, rgba(255, 255, 255, 0.025) 1px, transparent 1px) 0 0 / 28px 28px,
    radial-gradient(circle at 50% 45%, ${(p) => p.$accent}22, transparent 62%),
    #090a0a;
  padding: 18px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;

  &::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: repeating-linear-gradient(
      0deg,
      rgba(255, 255, 255, 0.015) 0px,
      rgba(255, 255, 255, 0.015) 1px,
      transparent 1px,
      transparent 3px
    );
  }
`;

const CornerRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: #8f9995;
  z-index: 1;
`;

const CenterSlate = styled.div`
  text-align: center;
  z-index: 1;
  padding: 8px 12px;
`;

const Big404 = styled.div`
  font-size: clamp(54px, 7.5vw, 88px);
  font-weight: 800;
  letter-spacing: -0.06em;
  line-height: 0.92;
  background: linear-gradient(135deg, #ffffff 15%, #bcebdd 60%, #ff5269 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
`;

const SlateTag = styled.div`
  margin-top: 8px;
  font-size: 12px;
  color: #c4d4cb;
  letter-spacing: 0.06em;
  text-transform: uppercase;
`;

const CopySide = styled.div`
  display: grid;
  gap: 16px;
`;

const Title = styled.h1`
  font-size: clamp(26px, 3vw, 38px);
  font-weight: 680;
  letter-spacing: -0.035em;
  line-height: 1.1;
  margin: 0;
`;

const Description = styled.p`
  color: #aeb5b2;
  font-size: 15px;
  line-height: 1.65;
  margin: 0;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 4px;
`;

const TimelineSection = styled.div`
  border-top: 1px solid #ffffff10;
  background: #0b0c0c;
  padding: 18px clamp(18px, 3vw, 34px) 24px;
  display: grid;
  gap: 12px;
`;

const TimelineHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
  color: #8f9894;
`;

const Ruler = styled.div`
  display: flex;
  justify-content: space-between;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  color: #66706c;
  padding: 0 4px 4px;
  border-bottom: 1px solid #ffffff0c;
`;

const Tracks = styled.div`
  position: relative;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
`;

const MissingClip = styled.div`
  border-radius: 14px;
  border: 1.5px dashed rgba(255, 82, 105, 0.55);
  background: rgba(230, 16, 53, 0.08);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  min-height: 82px;
`;

const ClipLink = styled(m(Link))<{ $accent: string; $active: boolean }>`
  border-radius: 14px;
  border: 1px solid ${(p) => (p.$active ? p.$accent : "#ffffff12")};
  background: ${(p) => (p.$active ? `${p.$accent}1a` : "#151717")};
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  min-height: 82px;
  transition: border-color 0.18s, background 0.18s;

  &:hover {
    border-color: ${(p) => p.$accent};
    background: ${(p) => `${p.$accent}18`};
  }
`;

const ClipTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #f2f5f3;
`;

const Wave = styled.div<{ $accent: string }>`
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 16px;
  span {
    flex: 1;
    border-radius: 2px;
    background: ${(p) => p.$accent};
    opacity: 0.55;
  }
`;

const clips = [
  {
    id: "home",
    href: "/",
    title: "Home Cut",
    code: "00:00:12:00",
    note: "TubeStudio landing & overview",
    accent: "#ff5269",
    Icon: Play,
    bars: [45, 80, 60, 95, 50, 75, 40, 85],
  },
  {
    id: "dashboard",
    href: "/dashboard",
    title: "Workspace",
    code: "00:01:24:10",
    note: "Channel dashboard & live metrics",
    accent: "#bcebdd",
    Icon: LayoutDashboard,
    bars: [60, 40, 90, 70, 85, 50, 95, 65],
  },
  {
    id: "ideas",
    href: "/ideas",
    title: "AI Ideas",
    code: "00:02:08:18",
    note: "Personalized hooks & video concepts",
    accent: "#dffa79",
    Icon: Lightbulb,
    bars: [35, 75, 90, 55, 80, 95, 60, 45],
  },
  {
    id: "scripts",
    href: "/scripts",
    title: "Script Studio",
    code: "00:03:15:04",
    note: "Versioned outlines & spoken scripts",
    accent: "#d4c4fa",
    Icon: ScrollText,
    bars: [70, 90, 45, 65, 85, 40, 75, 90],
  },
  {
    id: "discover",
    href: "/discover",
    title: "Discover",
    code: "00:05:19:22",
    note: "Explore formats & topic angles",
    accent: "#ffbf90",
    Icon: Compass,
    bars: [50, 65, 85, 40, 70, 90, 55, 80],
  },
] as const;

export function NotFoundView() {
  const [selected, setSelected] = useState<(typeof clips)[number] | null>(null);
  const reduced = useReducedMotion();

  const activeAccent = selected?.accent ?? "#ff5269";

  return (
    <LazyMotion features={domAnimation}>
      <Shell>
        <StudioWindow>
          <TopBar>
            <Lights aria-hidden="true">
              <span />
              <span />
              <span />
            </Lights>
            <MetaBar>
              <span>TUBESTUDIO // CUT_404.TS</span>
              <span>·</span>
              <span>24 FPS</span>
            </MetaBar>
            <LiveBadge>
              <i />
              Missing Frame
            </LiveBadge>
          </TopBar>

          <WorkspaceGrid>
            <Monitor $accent={activeAccent}>
              <CornerRow>
                <span>[ V1 · MASTER ]</span>
                <span>{selected ? selected.code : "00:04:04:00"}</span>
              </CornerRow>

              <CenterSlate>
                {selected ? (
                  <>
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        color: selected.accent,
                        fontSize: 12,
                        fontWeight: 600,
                        letterSpacing: "0.08em",
                        textTransform: "uppercase",
                        marginBottom: 8,
                      }}
                    >
                      <Sparkles size={14} />
                      Previewing Clip
                    </div>
                    <div
                      style={{
                        fontSize: "clamp(26px, 3.6vw, 38px)",
                        fontWeight: 720,
                        letterSpacing: "-0.03em",
                      }}
                    >
                      {selected.title}
                    </div>
                    <div style={{ color: "#aeb5b2", fontSize: 14, marginTop: 6 }}>
                      {selected.note}
                    </div>
                  </>
                ) : (
                  <>
                    <Big404>404</Big404>
                    <SlateTag>Clip offline · Scene not in timeline</SlateTag>
                  </>
                )}
              </CenterSlate>

              <CornerRow>
                <span>1920 × 1080</span>
                <span>{selected ? `JUMP → ${selected.href}` : "NO SIGNAL"}</span>
              </CornerRow>
            </Monitor>

            <CopySide>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  color: "var(--mint)",
                  fontSize: 13,
                  fontWeight: 560,
                }}
              >
                <Scissors size={15} />
                Left on the cutting room floor
              </div>
              <Title>This scene didn’t make the final cut</Title>
              <Description>
                The route you opened isn’t in this project’s timeline. Pick any
                active clip from the reel below to jump straight back into your
                workflow, or return to the home cut.
              </Description>
              <Actions>
                <Button tone="red" asChild>
                  <Link href="/">
                    <ArrowLeft size={16} />
                    Back to TubeStudio
                  </Link>
                </Button>
                <Button tone="lime" asChild>
                  <Link href="/dashboard">Open workspace</Link>
                </Button>
                <Button asChild>
                  <Link href="/help">
                    <HelpCircle size={15} />
                    Help
                  </Link>
                </Button>
              </Actions>
            </CopySide>
          </WorkspaceGrid>

          <TimelineSection aria-label="Studio route timeline">
            <TimelineHeader>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <Film size={14} color="#bcebdd" />
                TIMELINE · Hover a clip to preview or click to open
              </span>
              <span>Playhead: 00:04:04:00</span>
            </TimelineHeader>

            <Ruler aria-hidden="true">
              <span>00:00</span>
              <span>00:01</span>
              <span>00:02</span>
              <span>00:03</span>
              <span style={{ color: "#ff5269", fontWeight: 700 }}>00:04 (404)</span>
              <span>00:05</span>
            </Ruler>

            <Tracks>
              <MissingClip>
                <ClipTop style={{ color: "#ff8c9b" }}>
                  <span>MISSING_404</span>
                  <span style={{ fontSize: 11 }}>GAP</span>
                </ClipTop>
                <div style={{ fontSize: 12, color: "#9ba5a0" }}>
                  Unlinked URL segment
                </div>
              </MissingClip>

              {clips.map((clip) => {
                const { Icon } = clip;
                const isActive = selected?.id === clip.id;
                return (
                  <ClipLink
                    key={clip.id}
                    href={clip.href}
                    $accent={clip.accent}
                    $active={isActive}
                    onMouseEnter={() => setSelected(clip)}
                    onFocus={() => setSelected(clip)}
                    onMouseLeave={() => setSelected(null)}
                    whileHover={reduced ? undefined : { y: -3 }}
                    whileTap={reduced ? undefined : { scale: 0.98 }}
                  >
                    <ClipTop>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                        <Icon size={14} color={clip.accent} />
                        {clip.title}
                      </span>
                      <ArrowUpRight size={14} color="#8f9894" />
                    </ClipTop>
                    <Wave $accent={clip.accent} aria-hidden="true">
                      {clip.bars.map((h, idx) => (
                        <span key={idx} style={{ height: `${h}%` }} />
                      ))}
                    </Wave>
                  </ClipLink>
                );
              })}
            </Tracks>
          </TimelineSection>
        </StudioWindow>
      </Shell>
    </LazyMotion>
  );
}
