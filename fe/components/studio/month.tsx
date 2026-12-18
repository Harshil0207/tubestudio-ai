"use client";
import styled from "styled-components";
export const Month = styled.div`
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 6px;
  margin-top: 20px;
  text-align: center;
  button {
    border-radius: 13px;
    aspect-ratio: 1.2;
    background: #232525;
    transition: background 0.2s, color 0.2s;
  }
  button:hover {
    background: #363b39;
  }
  button[aria-pressed="true"] {
    background: var(--lime);
    color: #161816;
  }
  button[aria-current] {
    outline: 1px solid var(--mint);
  }
  @media (max-width: 580px) {
    gap: 3px;
    button {
      aspect-ratio: auto;
      min-height: 40px;
      border-radius: 8px;
    }
  }
`;
