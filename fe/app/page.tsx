"use client";
import Link from "next/link";
import Image from "next/image";
import styled from "styled-components";
import { ArrowUpRight, Play } from "lucide-react";
import { Button, Row } from "../components/ui";
import { PublicShell } from "../components/Public";
import preview from "./preview.png";
const Intro = styled.main`
  text-align: center;
  padding-top: clamp(32px, 5vw, 76px);
  h1 {
    font-size: clamp(44px, 6.5vw, 96px);
    letter-spacing: -0.065em;
    line-height: 1.02;
    font-weight: 600;
  }
  h1 span {
    color: var(--mint);
  }
  p {
    max-width: 570px;
    margin: 23px auto;
    font-size: clamp(16px, 1.5vw, 19px);
  }
  & > div {
    justify-content: center;
  }
  figure {
    margin: 48px auto 0;
    max-width: 1100px;
    background: linear-gradient(115deg, #c3efdc, #cbb9ff 52%, #ffbe96);
    padding: clamp(9px, 2vw, 25px);
    border-radius: 26px;
    position: relative;
  }
  img {
    width: 100%;
    display: block;
    height: auto;
    border-radius: 16px;
  }
  figcaption {
    color: #16171a;
    font-size: 13px;
    margin-top: 10px;
    font-weight: 550;
  }
`;
export default function Landing() {
  return (
    <PublicShell>
      <Intro>
        <h1>
          From channel insights
          <br />
          to <span>your next video.</span>
        </h1>
        <p>
          Set up your creator profile and explore how TubeStudio AI brings
          YouTube analytics, ideas and production into one workspace.
        </p>
        <Row>
          <Button asChild tone="lime">
            <Link href="/register">
              Create workspace <ArrowUpRight size={18} />
            </Link>
          </Button>
          <Button asChild>
            <Link href="/demo">
              <Play size={16} /> Explore demo
            </Link>
          </Button>
        </Row>
        <figure>
          <Link href="/demo">
            <Image
              src={preview}
              alt="Interactive channel dashboard demo with example video performance"
              priority
              sizes="(max-width:1100px) 92vw, 1050px"
            />
          </Link>
          <figcaption>Interactive prototype · Sample channel data</figcaption>
        </figure>
      </Intro>
    </PublicShell>
  );
}
