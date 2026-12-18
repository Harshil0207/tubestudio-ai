"use client";
import { YouTubeProvider, ChannelLabel } from "./studio/youtube";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect, useRef, type ReactNode } from "react";
import styled from "styled-components";
import {
  LayoutDashboard,
  Play,
  Dna,
  ChartNoAxesCombined,
  Compass,
  Lightbulb,
  ScrollText,
  ImageIcon,
  Clapperboard,
  Users,
  CalendarDays,
  Send,
  Settings,
  Search,
  Plus,
  LogOut,
  Menu,
  X,
  CircleHelp,
  Youtube,
} from "lucide-react";
import { api, type Profile } from "./api";
import { Logo, Button, Header, Row, Wrap, Form } from "./ui";
import {
  Context,
  defaults,
  initial,
  type State,
  type Draft,
} from "./studio/model";
import { Pill, Spread, Transition } from "./studio/system";
const pages = [
  ["/dashboard", "Channel dashboard", LayoutDashboard],
  ["/videos", "Channel videos", Play],
  ["/channel", "Channel DNA", Dna],
  ["/analytics", "Analytics", ChartNoAxesCombined],
  ["/discover", "Discover", Compass],
  ["/ideas", "AI Ideas", Lightbulb],
  ["/scripts", "Script Studio", ScrollText],
  ["/thumbnails", "Thumbnail Studio", ImageIcon],
  ["/video-studio", "Video Studio", Clapperboard],
  ["/calendar", "Content calendar", CalendarDays],
  ["/competitors", "Competitors", Users],
  ["/publishing", "Publishing", Send],
  ["/connect", "Connect YouTube", Youtube],
  ["/settings", "Creator settings", Settings],
  ["/help", "Help centre", CircleHelp],
] as const;
const Site = styled(Wrap)`
  width: min(1580px, 94%);
  header {
    flex-wrap: nowrap;
  }
  h1 {
    font-size: clamp(24px, 2.4vw, 34px);
    font-weight: 600;
  }
  .mobile {
    display: none;
  }
  @media (max-width: 850px) {
    .mobile {
      display: flex;
    }
    .wide {
      display: none;
    }
    header {
      gap: 6px;
    }
    .brand {
      flex: 1;
    }
  }
`;
const Body = styled.div`
  display: grid;
  grid-template-columns: 65px minmax(0, 1fr);
  gap: 29px;
  main {
    min-width: 0;
  }
  @media (max-width: 850px) {
    display: block;
  }
`;
const Rail = styled.nav`
  position: sticky;
  top: 12px;
  display: grid;
  gap: 3px;
  justify-content: center;
  background: #161717;
  border-radius: 24px;
  padding: 12px 0;
  align-self: start;
  z-index: 3;
  a {
    width: 43px;
    height: 43px;
    display: flex;
    justify-content: center;
    align-items: center;
    border-radius: 15px;
    color: #c4c7c5;
    transition: background 0.2s, color 0.2s;
    position: relative;
  }
  a:hover {
    background: #323333;
    color: white;
  }
  a[aria-current] {
    background: #421822;
    color: #ff6478;
  }
  span {
    display: none;
    position: absolute;
    left: 52px;
    white-space: nowrap;
    background: #292929;
    color: white;
    padding: 9px 13px;
    border-radius: 10px;
    box-shadow: 0 5px 17px #0005;
  }
  a:hover span,
  a:focus-visible span {
    display: block;
  }
  @media (max-width: 850px) {
    display: none;
  }
`;
const SearchControl = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #101010;
  border: 1px solid #373737;
  border-radius: 40px;
  padding: 0 0 0 18px;
  overflow: hidden;
  color: #babcbc;
  width: min(39vw, 580px);
  font-size: 14px;
  svg {
    padding: 11px 20px;
    width: 62px;
    height: 42px;
    background: #242424;
    color: white;
  }
  @media (max-width: 850px) {
    padding: 0;
    width: 40px;
    background: none;
    border: 0;
    svg {
      padding: 9px;
      background: none;
    }
  }
`;
const Avatar = styled(Link)`
  width: 43px;
  height: 43px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: linear-gradient(135deg, #bdeaff, #a796ff);
  color: #1c1530;
  font-weight: 750;
  font-size: 20px;
  flex: none;
`;
const Tabs = styled.nav`
  display: flex;
  gap: 24px;
  margin: 20px 0;
  overflow-x: auto;
  scrollbar-width: none;
  border-bottom: 1px solid #303030;
  a {
    color: #b8b8b8;
    white-space: nowrap;
    font-weight: 520;
    font-size: 14px;
    padding-bottom: 13px;
    position: relative;
  }
  a:hover,
  a[aria-current] {
    color: white;
  }
  a[aria-current]:after {
    content: "";
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: var(--red);
    border-radius: 2px;
  }
`;
const Dialog = styled.dialog`
  color: white;
  background: #161717;
  border: 1px solid #343735;
  width: min(500px, 94vw);
  padding: 24px;
  border-radius: 25px;
  max-height: 85dvh;
  &::backdrop {
    background: #000a;
    backdrop-filter: blur(5px);
  }
  nav {
    display: grid;
    margin-top: 16px;
  }
  nav a {
    display: flex;
    align-items: center;
    gap: 13px;
    padding: 12px;
    border-radius: 12px;
  }
  nav a:hover {
    background: #262827;
  }
`;
export default function Workspace({
  profile,
  children,
}: {
  profile: Profile | null;
  children: ReactNode;
}) {
  const [user, setUser] = useState(profile),
    [error, setError] = useState(""),
    [state, setState] = useState(defaults);
  const [query, setQuery] = useState(""),
    [creating, setCreating] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const path = usePathname(),
    router = useRouter();
  const key = user ? "ts:workspace:" + user.id : "";
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (profile) return;
    let active = true;
    api("me")
      .then((u) => {
        if (active) setUser(u);
      })
      .catch(() => {
        if (active) location.replace("/login");
      });
    return () => {
      active = false;
    };
  }, [profile]);
  useEffect(() => {
    if (!key) return;
    try {
      const saved = sessionStorage.getItem(key);
      if (saved) setState({ ...defaults, ...JSON.parse(saved) });
    } catch {
      setError("This tab cannot restore previous drafts.");
    }
    setLoaded(true);
  }, [key]);
  useEffect(() => {
    if (loaded && key) {
      try {
        sessionStorage.setItem(key, JSON.stringify(state));
      } catch {
        setError("Draft storage unavailable. Copy your work before closing.");
      }
    }
  }, [state, key, loaded]);
  useEffect(() => {
    modal.current?.close();
    const el = document.querySelector<HTMLElement>(
      "#studio-tabs [aria-current]"
    );
    if (!el?.parentElement) return;
    const tabs = el.parentElement;
    const align = () => {
      tabs.scrollLeft +=
        el.getBoundingClientRect().left -
        tabs.getBoundingClientRect().left +
        (el.offsetWidth - tabs.clientWidth) / 2;
    };
    align();
    window.addEventListener("resize", align);
    return () => window.removeEventListener("resize", align);
  }, [path, loaded]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        open(false);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  function open(create: boolean) {
    setCreating(create);
    setQuery("");
    modal.current?.showModal();
    requestAnimationFrame(() => modal.current?.querySelector("input")?.focus());
  }
  function update(s: Partial<State>) {
    setState((prev) => ({ ...prev, ...s }));
  }
  function edit(changes: Partial<Draft>) {
    setState((prev) => ({
      ...prev,
      draft: { ...prev.draft, approved: false, ...changes },
    }));
  }
  function start(title: string, hook = "") {
    if (!title.trim()) return;
    if (
      state.draft.title &&
      !window.confirm("Replace the active draft and its local versions?")
    )
      return;
    update({
      draft: {
        ...initial,
        title: title.trim(),
        script: hook
          ? "HOOK\n" +
            hook +
            "\n\nSETUP\nExplain the problem.\n\nDEMO\nCompare the results.\n\nCLOSING\nWhat should we try next?"
          : "",
      },
    });
    modal.current?.close();
    router.push("/scripts");
  }
  async function logout() {
    try {
      await api("logout", {});
      location.replace("/login");
    } catch {
      setError("Could not sign out. Please retry.");
    }
  }
  if (!user)
    return (
      <Wrap>
        <p role="status">Checking your session…</p>
      </Wrap>
    );
  const current = pages.find(([href]) => href === path);
  const matches = pages.filter(([, label]) =>
    label.toLowerCase().includes(query.trim().toLowerCase())
  );
  return (
    <Context.Provider value={{ user, setUser, state, update, edit, start }}>
      <YouTubeProvider>
        <Site>
          <Header>
            <Row className="brand">
              <button
                className="mobile"
                aria-label="Menu"
                onClick={() => open(false)}
              >
                <Menu />
              </button>
              <Logo />
            </Row>
            <SearchControl
              aria-label="Search workspace"
              onClick={() => open(false)}
            >
              <span className="wide">Search workspace　 ·　 Ctrl K</span>
              <Search size={20} />
            </SearchControl>
            <Row>
              <Button onClick={logout} aria-label="Sign out">
                <LogOut size={16} />
                <span className="wide">Sign out</span>
              </Button>
              <Avatar className="wide" href="/settings" aria-label="Profile">
                {user.name[0]?.toUpperCase()}
              </Avatar>
            </Row>
          </Header>
          <Body>
            <Rail aria-label="Workspace">
              {pages.map(([href, label, Icon]) => (
                <Link
                  key={href}
                  href={href}
                  aria-label={label}
                  aria-current={href === path ? "page" : undefined}
                >
                  <Icon size={20} />
                  <span>{label}</span>
                </Link>
              ))}
            </Rail>
            <main inert={!loaded} data-ready={loaded}>
              <Spread>
                <Row>
                  <Avatar href="/settings">
                    {user.name[0]?.toUpperCase()}
                  </Avatar>
                  <div>
                    <h1>
                      {current?.[1] ||
                        (path === "/onboarding"
                          ? "Creator onboarding"
                          : "Subscription")}
                    </h1>
                    <small>
                      {user.name} · <ChannelLabel />
                    </small>
                  </div>
                </Row>
                <Row>
                  <Link className="wide" href="/connect">
                    <Pill>
                      <Youtube size={16} /> Channel
                    </Pill>
                  </Link>
                  <Button tone="red" onClick={() => open(true)}>
                    <Plus size={17} />
                    New project
                  </Button>
                </Row>
              </Spread>
              <Tabs id="studio-tabs" aria-label="Channel navigation">
                {[
                  [0, "Overview"],
                  [1, "Videos"],
                  [3, "Analytics"],
                  [4, "Discover"],
                  [5, "AI Ideas"],
                  [6, "Scripts"],
                  [7, "Thumbnails"],
                  [8, "Video Studio"],
                  [9, "Calendar"],
                  [11, "Publishing"],
                  [13, "Settings"],
                ].map(([i, title]) => {
                  const href = pages[Number(i)][0];
                  return (
                    <Link
                      key={href}
                      aria-current={path === href ? "page" : undefined}
                      href={href}
                    >
                      {title}
                    </Link>
                  );
                })}
              </Tabs>
              {error && <p role="alert">{error}</p>}
              <Transition>{children}</Transition>
            </main>
          </Body>
          <Dialog ref={modal} aria-label="Workspace actions">
            <Spread>
              <h2>{creating ? "New project" : "Workspace"}</h2>
              <button aria-label="Close" onClick={() => modal.current?.close()}>
                <X />
              </button>
            </Spread>
            {creating ? (
              <Form
                onSubmit={(e) => {
                  e.preventDefault();
                  start(query);
                }}
              >
                <label>
                  Video title
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    required
                    maxLength={100}
                  />
                </label>
                <small>
                  One active draft per browser tab. Copy your work before
                  closing.
                </small>
                <Button disabled={!query.trim()} tone="lime">
                  Start script
                </Button>
              </Form>
            ) : (
              <>
                <Form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (matches[0]) {
                      modal.current?.close();
                      router.push(matches[0][0]);
                    }
                  }}
                >
                  <input
                    type="search"
                    aria-label="Find page"
                    placeholder="Search pages"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </Form>
                <nav>
                  {matches.map(([href, label, Icon]) => (
                    <Link
                      href={href}
                      key={href}
                      onClick={() => modal.current?.close()}
                    >
                      <Icon size={18} />
                      {label}
                    </Link>
                  ))}
                  {!matches.length && <p>No matching pages.</p>}
                </nav>
              </>
            )}
          </Dialog>
        </Site>
      </YouTubeProvider>
    </Context.Provider>
  );
}
