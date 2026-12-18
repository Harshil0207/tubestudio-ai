"use client";
import styled from "styled-components";

const Skeleton = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin: 6vh 4vw;
  span {
    grid-column: 1 / -1;
    color: var(--soft);
  }
  i {
    background: #181b1a;
    border-radius: 22px;
    min-height: 125px;
    animation: pulse 1.4s ease-in-out infinite alternate;
  }
  i:last-child {
    grid-column: 1 / -1;
    min-height: 310px;
  }
  @keyframes pulse {
    to {
      opacity: 0.48;
    }
  }
  @media (max-width: 740px) {
    grid-template-columns: repeat(2, 1fr);
  }
`;

export default function Loading() {
  return (
    <Skeleton role="status">
      <span>Loading workspace…</span>
      <i />
      <i />
      <i />
      <i />
      <i />
    </Skeleton>
  );
}
