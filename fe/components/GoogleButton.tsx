"use client";
import { useEffect, useState } from "react";
import styled from "styled-components";

const Google = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  width: 100%;
  margin-top: 24px;
  padding: 12px 16px;
  min-height: 46px;
  border-radius: 28px;
  color: #202124;
  background: #fff;
  border: 1px solid #dadce0;
  font-weight: 540;
  transition: background 0.18s, box-shadow 0.18s;
  &:hover {
    background: #f4f7ff;
    box-shadow: 0 2px 9px #0003;
  }
  &:disabled {
    opacity: 0.76;
  }
`;
const Divider = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 13px;
  color: var(--soft);
  margin-top: 21px;
  &:before,
  &:after {
    content: "";
    height: 1px;
    background: #343735;
    flex: 1;
  }
`;
const messages: Record<string, string> = {
  existing:
    "This email already has a password account. Sign in with your email and password.",
  cancelled: "Google sign-in was cancelled. You can try again.",
  expired: "This sign-in request has expired. Please start again.",
  failed: "Google sign-in failed. Try again or use email.",
};
export default function GoogleButton({
  register,
  disabled,
}: {
  register: boolean;
  disabled: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    const url = new URL(location.href);
    const cause = url.searchParams.get("google");
    if (cause) {
      setError(
        Object.hasOwn(messages, cause) ? messages[cause] : messages.failed
      );
      url.searchParams.delete("google");
      history.replaceState(history.state, "", url.href);
    }
    const restore = () => setBusy(false);
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  async function start() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/v1/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ register }),
      });
      if (!res.ok) {
        setError(
          res.status === 503
            ? "Google sign-in is not configured yet. Please use email instead."
            : res.status === 429
            ? "Too many attempts. Try again in a minute."
            : messages.failed
        );
        setBusy(false);
        return;
      }
      const target = new URL((await res.json()).url);
      if (target.origin !== "https://accounts.google.com") throw Error();
      location.assign(target.href);
    } catch {
      setError(messages.failed);
      setBusy(false);
    }
  }
  return (
    <>
      <Google
        type="button"
        onClick={start}
        disabled={disabled || busy}
        aria-busy={busy}
      >
        <svg aria-hidden="true" viewBox="0 0 48 48" width="20" height="20">
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
          />
          <path
            fill="#4285F4"
            d="M47.49 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h13.22a11.4 11.4 0 0 1-4.9 7.45l7.73 6C44.58 38.29 47.49 32.09 47.49 24.55Z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59a14.6 14.6 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19Z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
          />
        </svg>
        {busy ? "Opening Google…" : "Continue with Google"}
      </Google>
      {error && (
        <p role="alert" style={{ color: "#ff9ca9", fontSize: 14 }}>
          {error}
        </p>
      )}
      <Divider>or continue with email</Divider>
    </>
  );
}
