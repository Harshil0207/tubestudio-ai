"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import styled from "styled-components";
import { Button, Row, Header, Logo, Wrap } from "./ui";
import {
  Art,
  Grid,
  Card,
  Stack,
  Split,
  Go,
  Fields,
  Transition,
  Action,
} from "./studio/system";
const pages = {
  features: ["Features", "From channel analysis to a production plan"],
  pricing: [
    "Pricing",
    "Compare proposed monthly plans. No payments are collected.",
  ],
  about: ["About TubeStudio", "An independent workspace for YouTube creators."],
  contact: ["Contact", "Prepare a support request for the development team."],
  privacy: ["Privacy", "How this development build handles your information."],
  terms: ["Terms of use", "Development preview · Usage guidelines"],
  cookies: ["Cookies and storage", "How this browser remembers your session."],
  help: ["Help centre", "Answers for the current development build."],
  "forgot-password": [
    "Password recovery",
    "Preview the recovery flow without sending email.",
  ],
  "reset-password": [
    "Reset password",
    "Account recovery is not connected to an email provider.",
  ],
  "verify-email": [
    "Email verification",
    "Verify your address once email delivery is enabled.",
  ],
};
const Footer = styled.footer`
  margin-top: 54px;
  padding: 25px 0;
  display: flex;
  gap: 12px 21px;
  flex-wrap: wrap;
  border-top: 1px solid var(--edge);
  a {
    font-size: 14px;
    color: #aeb5b2;
  }
  a:hover {
    color: var(--mint);
  }
`;
const Head = styled(Header)`
  nav {
    display: flex;
    gap: 22px;
    font-size: 14px;
  }
  a:hover {
    color: var(--mint);
  }
  @media (max-width: 850px) {
    nav {
      order: 3;
      width: 100%;
      justify-content: center;
      gap: 13px;
      padding: 14px 0;
    }
    flex-wrap: wrap;
  }
`;
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <Wrap>
      <Head>
        <Logo />
        <nav>
          {(["features", "pricing", "about", "help"] as const).map((k) => (
            <Link key={k} href={"/" + k}>
              {pages[k][0]}
            </Link>
          ))}
        </nav>
        <Row>
          <Link href="/login">Sign in</Link>
          <Button tone="red" asChild>
            <Link href="/register">Get started</Link>
          </Button>
        </Row>
      </Head>
      <Transition>{children}</Transition>
      <Footer>
        {Object.entries(pages)
          .slice(0, 8)
          .map(([k, [title]]) => (
            <Link key={k} href={"/" + k}>
              {title}
            </Link>
          ))}
        <Link href="/dashboard">Workspace</Link>
      </Footer>
    </Wrap>
  );
}
const faq = [
  [
    "How do I explore the dashboard?",
    "Select Show sample data on Overview, or open the public demo without signing in.",
  ],
  [
    "Where is my work saved?",
    "Connected channels save ideas, script versions and production dates in PostgreSQL. Unsaved edits stay in the current tab.",
  ],
  [
    "Can I connect or publish to YouTube?",
    "Connect in Settings. Read access and upload access are separate. With upload permission, review the exact file and approve each YouTube upload.",
  ],
  [
    "How do I remove a draft?",
    "For saved projects, open Edit brief in your idea library and choose Delete project. Clear local workspace in Settings removes the tab copy only.",
  ],
];
const copy = {
  privacy: [
    [
      "Optional AI coaching",
      "We encrypt your provider key on the server. Confirmed idea requests share your profile, topic, format, recent upload titles and prior idea titles with feedback. Script requests share your profile, idea brief and target duration. Thumbnail concepts use the topic and preferences. When you confirm analysis, we send your channel preferences and up to 20 recent titles, potentially including private titles, to your chosen provider. We store the latest suggestion until you replace it, save your channel profile again or disconnect. Removing your key in Settings stops future requests. Your provider controls its own retention and billing.",
    ],
    [
      "YouTube data",
      "With your consent we store channel details, recent uploads, optional analytics and an encrypted refresh token in PostgreSQL. Daily sync replaces the snapshot. Disconnect in Settings to erase it and request revocation. You can also remove access in your Google Account.",
    ],
    [
      "Profile data",
      "The local API stores your email, a password hash and creator preferences in PostgreSQL. Sign out to revoke the current session.",
    ],
    [
      "Drafts and media",
      "Saved projects, script versions and calendar dates stay in your account after disconnect. Reconnect the same channel to manage them. Connected media uploads, rendered files and covers are stored in the app database. Disconnecting removes those files, the competitor list and upload records. Copies already sent to YouTube remain on YouTube.",
    ],
  ],
  terms: [
    [
      "Sample output",
      "Sample metrics, ideas and previews are illustrative. They do not predict reach or represent an official YouTube service.",
    ],
    [
      "Ownership",
      "Use footage and other material you have permission to use. Review titles, facts and licensing before publishing.",
    ],
  ],
  cookies: [
    [
      "Account cookies",
      "HTTP-only access and refresh cookies keep you signed in. Access lasts 15 minutes and refresh credentials rotate on use. Sign out to revoke this session.",
    ],
    [
      "Browser storage",
      "The native workspace uses session storage for your draft. The standalone demo is sandboxed. No advertising cookies are required.",
    ],
  ],
  about: [
    [
      "For independent creators",
      "Bring research, planning and production into a single workflow. Start with a profile and explore video formats using the sample channel.",
    ],
    [
      "Creator control",
      "Edit your script, build a thumbnail and review a draft. Connected uploads require your approval. Sample mode stays local.",
    ],
  ],
};
function Contact() {
  const [text, set] = useState(""),
    [status, setStatus] = useState("");
  return (
    <Card>
      <Fields>
        <label>
          Support note
          <textarea
            placeholder="What happened? What did you expect?"
            value={text}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <small>
          Copy this draft to share separately. Nothing is sent from this
          preview.
        </small>
        <Button
          disabled={!text.trim()}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setStatus("Copied to clipboard");
            } catch {
              setStatus("Select your message and copy it manually.");
            }
          }}
        >
          Copy message
        </Button>
        <span role="status">{status}</span>
      </Fields>
    </Card>
  );
}
function Content({ page }: { page: keyof typeof pages }) {
  if (page === "pricing")
    return (
      <Grid>
        {["Free", "Creator", "Pro", "Studio"].map((t, i) => (
          <Card key={t}>
            <Stack>
              <Art
                index={i}
                caption={t}
                title={"₹" + [0, 299, 699, 1499][i] + "/mo"}
              />
              <p>
                {
                  [
                    "Profile, sample insights and ideas",
                    "Expanded scripting and planning",
                    "Thumbnail and video production",
                    "Multi-channel workflows",
                  ][i]
                }
              </p>
              <Go href="/register">Try free preview</Go>
            </Stack>
          </Card>
        ))}
      </Grid>
    );
  if (page === "features")
    return (
      <Grid>
        {[
          "Channel DNA",
          "Idea discovery",
          "Script Studio",
          "Thumbnail Studio",
          "Video Studio",
          "Publishing review",
        ].map((t, i) => (
          <Stack key={t}>
            <Art caption={"0" + (i + 1)} index={i} title={t} />
            <p>
              {
                [
                  "Define your audience and style.",
                  "Explore sample briefs and save ideas.",
                  "Edit, version and export a script.",
                  "Build a 16:9 thumbnail in your browser.",
                  "Preview your own local footage.",
                  "Review metadata without uploading.",
                ][i]
              }
            </p>
          </Stack>
        ))}
      </Grid>
    );
  if (page === "help")
    return (
      <Card>
        {faq.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </Card>
    );
  if (page === "contact") return <Contact />;
  if (
    page === "forgot-password" ||
    page === "reset-password" ||
    page === "verify-email"
  )
    return (
      <Card>
        <Stack>
          <h2>Email service pending</h2>
          <p>
            This preview cannot send a code, verify your email or change your
            password. Do not enter credentials here.
          </p>
          <Row>
            {page === "forgot-password" && (
              <Go href="/reset-password">Preview next step</Go>
            )}
            <Go href="/login">Back to sign in</Go>
          </Row>
        </Stack>
      </Card>
    );
  return (
    <Grid>
      {copy[page].map(([title, text]) => (
        <Card key={title}>
          <h2>{title}</h2>
          <p>{text}</p>
        </Card>
      ))}
    </Grid>
  );
}
export function PublicPage({ page }: { page: keyof typeof pages }) {
  const [title, desc] = pages[page];
  return (
    <PublicShell>
      <Stack>
        <div style={{ padding: "5vh 0 1vh" }}>
          <h1>{title}</h1>
          <p>{desc}</p>
        </div>
        {["features", "pricing"].includes(page) ? (
          <Content page={page} />
        ) : (
          <Split>
            <Content page={page} />
            <Stack>
              <Art
                caption="TubeStudio AI"
                title="Explore the workspace"
                index={1}
              />
              <Row>
                <Go href="/demo" tone="lime">
                  Open demo
                </Go>
                <Action href={page === "help" ? "/contact" : "/help"}>
                  {page === "help" ? "Contact" : "Help centre"}
                </Action>
              </Row>
            </Stack>
          </Split>
        )}
      </Stack>
    </PublicShell>
  );
}
