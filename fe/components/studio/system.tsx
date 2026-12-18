"use client";
import styled from "styled-components";
import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import {
  m,
  LazyMotion,
  domAnimation,
  MotionConfig,
  useReducedMotion,
} from "framer-motion";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";
import { Panel, Orbit, Row, Button, Accent } from "../ui";
export const colors = ["#bcebdd", "#d4c4fa", "#ffbf90", "#dffa79"];
export const Stack = styled.div`
  display: grid;
  align-content: start;
  gap: 18px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
`;
export const Split = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.95fr) minmax(300px, 1fr);
  align-items: start;
  gap: 20px;
  > * {
    min-width: 0;
  }
  @media (max-width: 940px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;
export const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(275px, 100%), 1fr));
  gap: 18px;
  > * {
    min-width: 0;
  }
`;
export const Spread = styled(Row)`
  justify-content: space-between;
`;
export const Card = styled(Panel)`
  padding: clamp(17px, 1.65vw, 25px);
  border-radius: 21px;
  h2 {
    font-size: 20px;
  }
  details {
    padding: 16px 0;
    border-bottom: 1px solid var(--edge);
  }
  summary {
    cursor: pointer;
    font-weight: 550;
  }
`;
export const Pill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  background: #ffffff0c;
  font-size: 12px;
  color: #c4d4cb;
  border-radius: 22px;
  padding: 6px 11px;
`;
export const Action = styled(Link)`
  color: var(--lime);
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  &:hover {
    text-decoration: underline;
  }
`;
export const Chip = styled.button`
  background: #232525;
  color: #d1d6d2;
  padding: 9px 13px;
  border-radius: 10px;
  font-size: 13px;
  transition: color 0.2s, background 0.2s;
  &:hover {
    background: #363b38;
  }
  &[aria-pressed="true"] {
    background: var(--mint);
    color: #102219;
  }
`;
export const ListRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 0;
  border-bottom: 1px solid var(--edge);
  &:last-child {
    border: none;
    padding-bottom: 0;
  }
  small {
    display: block;
    margin-top: 4px;
  }
  b {
    font-weight: 550;
    overflow-wrap: anywhere;
  }
  > div {
    min-width: 0;
  }
`;
export const Fields = styled.div`
  display: grid;
  gap: 16px;
  min-width: 0;
  label {
    display: grid;
    gap: 8px;
    font-size: 14px;
    min-width: 0;
  }
  input,
  textarea,
  select {
    background: #0c0d0d;
    border: 1px solid #363937;
    border-radius: 12px;
    width: 100%;
    min-width: 0;
    padding: 13px;
    line-height: 1.5;
  }
  textarea {
    resize: vertical;
    min-height: 130px;
  }
  input[type="color"] {
    height: 48px;
    padding: 5px;
  }
`;
const Banner = styled(Accent)`
  padding: 23px;
  min-height: 142px;
  display: grid;
  gap: 9px;
  align-content: center;
  > svg {
    width: 53%;
    height: 145%;
    right: -9%;
    bottom: -24%;
  }
  h2 {
    font-size: clamp(22px, 2vw, 33px);
    line-height: 1.1;
  }
  h2,
  small,
  p {
    max-width: 60%;
  }
  p {
    font-size: 13px;
    margin: 0;
  }
`;
export function Art({
  index = 0,
  caption,
  title,
  children,
}: {
  index?: number;
  caption: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <Banner $color={colors[index % 4]}>
      <small>{caption}</small>
      <h2>{title}</h2>
      {children}
      <Orbit variant={index} />
    </Banner>
  );
}
export function Go({
  href,
  children,
  tone = "dark",
}: {
  href: string;
  children: ReactNode;
  tone?: "red" | "lime" | "dark";
}) {
  return (
    <Button asChild tone={tone}>
      <Link href={href}>
        {children}
        <ArrowUpRight size={16} />
      </Link>
    </Button>
  );
}
export const stages = [
  ["/scripts", "Script Studio"],
  ["/thumbnails", "Thumbnail Studio"],
  ["/video-studio", "Video Studio"],
  ["/publishing", "Publishing"],
];
export function Steps() {
  const path = usePathname();
  return (
    <Card>
      <h2>Production</h2>
      {stages.map(([url, label], i) => (
        <ListRow key={url}>
          <Link
            style={{
              width: "100%",
              color: path === url ? "var(--lime)" : "inherit",
            }}
            href={url}
          >
            <Spread>
              <span>
                0{i + 1}　 {label}
              </span>
              {path === url ? <Check size={17} /> : <ArrowUpRight size={15} />}
            </Spread>
          </Link>
        </ListRow>
      ))}
    </Card>
  );
}
export function Transition({ children }: { children: ReactNode }) {
  const path = usePathname(),
    reduced = useReducedMotion();
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation} strict>
        <m.div
          key={path}
          initial={reduced ? false : { opacity: 0.9, y: 9 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.2, 0.72, 0.3, 1] }}
        >
          {children}
        </m.div>
      </LazyMotion>
    </MotionConfig>
  );
}
