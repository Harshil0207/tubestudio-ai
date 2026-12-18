"use client";
import { Transition } from "./studio/system";
import GoogleButton from "./GoogleButton";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import styled from "styled-components";
import { ArrowRight } from "lucide-react";
import { Accent, Button, Form, Header, Logo, Orbit, Panel, Wrap } from "./ui";
import { api } from "./api";
const Grid = styled.div`
  max-width: 970px;
  margin: 7vh auto;
  display: grid;
  grid-template-columns: 1fr 1.12fr;
  gap: 20px;
  section {
    padding: clamp(25px, 4vw, 54px);
  }
  p a {
    color: var(--mint);
  }
  @media (max-width: 740px) {
    grid-template-columns: 1fr;
    margin: 15px auto;
    & > div:first-child {
      display: none;
    }
  }
`;
export default function Auth({ register = false }: { register?: boolean }) {
  const [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError("");
    const fields = new FormData(e.currentTarget);
    try {
      await api(
        register ? "register" : "login",
        Object.fromEntries([...fields].map(([k, v]) => [k, String(v)]))
      );
      location.replace(register ? "/settings" : "/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
      setPending(false);
    }
  }
  return (
    <Wrap>
      <Header>
        <Logo />
        <Button asChild>
          <Link href="/demo">Explore demo</Link>
        </Button>
      </Header>
      <Transition>
        <Grid>
          <Accent $color={register ? "#d2c4f5" : "#bbebdb"}>
            <h2>
              Your channel.
              <br />
              Your studio.
            </h2>
            <p>Keep your audience, language and creative focus together.</p>
            <Orbit />
          </Accent>
          <Panel>
            <h1>{register ? "Create account" : "Welcome back"}</h1>
            <GoogleButton register={register} disabled={pending} />
            <Form onSubmit={submit}>
              {register && (
                <label>
                  Creator name
                  <input
                    name="name"
                    autoComplete="name"
                    maxLength={60}
                    required
                  />
                </label>
              )}
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={12}
                  maxLength={128}
                  required
                />
                {register && <small>Use at least 12 characters.</small>}
              </label>
              {error && <div role="alert">{error}</div>}
              <Button tone="red" disabled={pending}>
                {pending
                  ? "Please wait…"
                  : register
                  ? "Create account"
                  : "Sign in"}
                <ArrowRight size={17} />
              </Button>
            </Form>
            {!register && (
              <p>
                <Link href="/forgot-password">Forgot password?</Link>
              </p>
            )}
            <p>
              {register ? "Already registered? " : "New here? "}
              <Link href={register ? "/login" : "/register"}>
                {register ? "Sign in" : "Create account"}
              </Link>
            </p>
          </Panel>
        </Grid>
      </Transition>
    </Wrap>
  );
}
