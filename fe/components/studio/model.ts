import { createContext, useContext } from "react";
import type { Profile } from "../api";
export const uploads = [
  {
    title: "7 AI Tools I Actually Use Every Day",
    duration: "7:51",
    topic: "7 AI TOOLS",
    views: 128,
    ctr: 8.2,
    watch: 62,
  },
  {
    title: "My Productive Desk Setup Tour",
    duration: "9:40",
    topic: "DESK TOUR",
    views: 86,
    ctr: 6.5,
    watch: 54,
  },
  {
    title: "I Tried Local AI for 30 Days",
    duration: "7:55",
    topic: "LOCAL AI",
    views: 72,
    ctr: 5.8,
    watch: 47,
  },
];
export const ideas = [
  [
    "I Replaced My Entire Tech Stack With AI",
    "AI tools",
    "How much of my workflow can one assistant handle?",
    0,
  ],
  [
    "Build a Second Brain in 15 Minutes",
    "Workflow",
    "What if you could find every note in seconds?",
    1,
  ],
  [
    "My Minimal Desk Setup for Deep Work",
    "Desk setup",
    "I removed everything except three tools.",
    1,
  ],
  [
    "5 Hidden AI Features You Should Try",
    "AI features",
    "Your favorite tool might already do this.",
    0,
  ],
  [
    "I Automated My Morning Routine",
    "Automation",
    "Can I clear my inbox before breakfast?",
    0,
  ],
  [
    "Can a $500 Laptop Run Local AI?",
    "Local AI",
    "Can this budget laptop run an assistant offline?",
    2,
  ],
] as const;
export const initial = {
  projectId: "",
  title: "",
  script: "",
  versions: [] as string[],
  caption: "",
  color: "#7349db",
  description: "",
  privacy: "Private",
  approved: false,
  date: "",
};
export type Draft = typeof initial;
export const defaults = {
  draft: initial,
  saved: [] as number[],
  rejected: [] as number[],
  watch: [] as string[],
  sample: false,
};
export type State = typeof defaults;
type Store = {
  user: Profile;
  setUser: (u: Profile) => void;
  state: State;
  update: (s: Partial<State>) => void;
  edit: (changes: Partial<Draft>) => void;
  start: (title: string, hook?: string) => void;
};
export const Context = createContext<Store | null>(null);
export function useStudio() {
  const value = useContext(Context);
  if (!value) throw Error("Missing workspace");
  return value;
}
export function localDay(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
