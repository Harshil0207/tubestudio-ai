"use client";
import Link from "next/link";
import { Slot } from "@radix-ui/react-slot";
import { Play } from "lucide-react";
import styled, { css } from "styled-components";
import type { ComponentProps } from "react";

export const Wrap = styled.div`
  width: min(1340px, 92%);
  margin: auto;
  padding-bottom: 50px;
`;
export const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 13px;
  flex-wrap: wrap;
`;
export const Header = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22px 0;
  gap: 12px;
  @media (max-width: 560px) {
    padding: 16px 0;
    gap: 7px;
    flex-wrap: wrap;
  }
`;
const Wordmark = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  letter-spacing: -1.1px;
  font-size: 22px;
  font-weight: 730;
  svg {
    background: var(--red);
    padding: 5px 8px;
    border-radius: 9px;
    width: 36px;
    height: 26px;
  }
  span {
    color: #ff5269;
    font-size: 16px;
    margin-left: -4px;
  }
  @media (max-width: 560px) {
    font-size: 18px;
    svg {
      width: 30px;
      height: 23px;
    }
  }
`;
export function Logo() {
  return (
    <Wordmark href="/">
      <Play fill="white" />
      TubeStudio<span>AI</span>
    </Wordmark>
  );
}
const interactive = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  background: #232423;
  color: #f3f6f4;
  border-radius: 30px;
  padding: 12px 20px;
  font-size: 14px;
  min-height: 44px;
  font-weight: 560;
  transition: transform 0.18s, background 0.18s;
  &:hover {
    transform: translateY(-2px);
    background: #303230;
  }
  @media (max-width: 560px) {
    font-size: 13px;
    padding: 10px 14px;
  }
`;
type Props = ComponentProps<"button"> & {
  asChild?: boolean;
  tone?: "red" | "lime" | "dark";
};
const Control = styled.button<{ $tone: Props["tone"] }>`
  ${interactive}
  ${(p) =>
    p.$tone === "red" &&
    css`
      background: #e61035;
      &:hover {
        background: #f02144;
      }
    `}
 ${(p) =>
    p.$tone === "lime" &&
    css`
      background: var(--lime);
      color: #171911;
      &:hover {
        background: #ebffae;
      }
    `}
`;
export function Button({ asChild, tone, ...props }: Props) {
  return <Control as={asChild ? Slot : "button"} $tone={tone} {...props} />;
}
export const Panel = styled.section`
  padding: clamp(20px, 2.4vw, 34px);
  border: 1px solid #ffffff0c;
  border-radius: 24px;
  background: var(--panel);
  min-width: 0;
`;
export const Form = styled.form`
  display: grid;
  gap: 18px;
  margin-top: 24px;
  label {
    display: grid;
    gap: 7px;
    font-size: 14px;
    font-weight: 500;
  }
  input {
    width: 100%;
    background: #090a0a;
    border: 1px solid #373939;
    border-radius: 13px;
    padding: 14px;
  }
  [role="alert"] {
    color: #ff9ca9;
  }
  [role="status"] {
    color: var(--mint);
  }
`;
export const Accent = styled.div<{ $color?: string }>`
  background: ${(p) => p.$color || "var(--mint)"};
  border-radius: 24px;
  position: relative;
  overflow: hidden;
  isolation: isolate;
  padding: clamp(24px, 3vw, 46px);
  color: #101614;
  p,
  small {
    color: #274037;
  }
  h2 {
    font-size: clamp(26px, 3vw, 44px);
  }
  & > svg {
    position: absolute;
    width: 90%;
    height: 80%;
    right: -18%;
    bottom: -26%;
    z-index: -1;
    pointer-events: none;
  }
`;
export function Orbit({ variant = 0 }: { variant?: number }) {
  return (
    <svg
      aria-hidden
      viewBox="-100 -100 200 200"
      fill="none"
      stroke="#13271f"
      strokeWidth=".8"
    >
      {Array.from({ length: 45 }, (_, i) =>
        variant % 3 === 1 ? (
          <rect
            key={i}
            x="-56"
            y="-56"
            width="112"
            height="112"
            rx="14"
            transform={`translate(0 ${i * 1.4 - 31}) rotate(${i * 1.8})`}
          />
        ) : variant % 3 === 2 ? (
          <circle
            key={i}
            cx={Math.round(Math.cos(i * 0.1) * 28)}
            cy={Math.round(Math.sin(i * 0.1) * 28)}
            r={21 + i * 1.45}
          />
        ) : (
          <ellipse
            key={i}
            rx="86"
            ry="37"
            transform={"rotate(" + i * 4 + ") translate(" + i / 2 + " 0)"}
          />
        )
      )}
    </svg>
  );
}
