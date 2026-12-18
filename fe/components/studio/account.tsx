"use client";
import { ProviderSettings } from "./dna";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "../api";
import { Button, Form, Row } from "../ui";
import { Art, Card, Go, Stack, Split, Action, ListRow } from "./system";
import { useStudio, defaults } from "./model";
const fields = [
  ["name", "Creator name", 60],
  ["niche", "Channel niche", 100],
  ["language", "Language", 40],
  ["audience", "Target audience", 160],
] as const;
export function Settings({ onboarding = false }: { onboarding?: boolean }) {
  const { user, setUser, update } = useStudio(),
    router = useRouter();
  const [pending, setPending] = useState(false),
    [saved, setSaved] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError("");
    setSaved(false);
    const data = new FormData(e.currentTarget);
    try {
      setUser(
        await api(
          "me",
          Object.fromEntries(fields.map(([k]) => [k, String(data.get(k))]))
        )
      );
      setSaved(true);
      if (onboarding) router.push("/connect");
    } catch {
      setError("Could not save. Check the fields or sign in again.");
    } finally {
      setPending(false);
    }
  }
  return (
    <Split>
      <Stack>
        <Art
          caption={onboarding ? "Step 1 of 2" : "Creator profile"}
          title={user.name}
        >
          <p>{user.email}</p>
        </Art>
        <Card>
          <h2>Creator preferences</h2>
          <Form onSubmit={save} onChange={() => setSaved(false)}>
            {fields.map(([key, label, max]) => (
              <label key={key}>
                {label}
                <input
                  name={key}
                  required={key === "name" || key === "language"}
                  maxLength={max}
                  defaultValue={user[key]}
                />
              </label>
            ))}
            <Row>
              <Button tone="lime" disabled={pending}>
                {pending
                  ? "Saving…"
                  : onboarding
                  ? "Save and continue"
                  : "Save preferences"}
              </Button>
              {saved && <span role="status">Preferences saved</span>}
              {error && <span role="alert">{error}</span>}
            </Row>
          </Form>
        </Card>
        {!onboarding && <ProviderSettings />}
      </Stack>
      <Stack>
        <Card>
          <h2>Account</h2>
          <ListRow>
            Channel<Action href="/connect">Manage YouTube</Action>
          </ListRow>
          <ListRow>
            Profile<Action href="/onboarding">Onboarding</Action>
          </ListRow>
          <ListRow>
            Plan<Action href="/subscription">Subscription</Action>
          </ListRow>
          <ListRow>
            Email<Action href="/verify-email">Verification</Action>
          </ListRow>
          <ListRow>
            Data controls<Action href="/privacy">Privacy</Action>
          </ListRow>
        </Card>
        <Card>
          <h2>Local drafts</h2>
          <p>
            Only your profile is saved to your account. Drafts, saved ideas and
            watchlists stay in this browser tab.
          </p>
          <Button
            onClick={() => {
              if (
                confirm("Clear all drafts and sample selections in this tab?")
              )
                update(defaults);
            }}
          >
            Clear local workspace
          </Button>
        </Card>
        <Go href="/dashboard">Back to dashboard</Go>
      </Stack>
    </Split>
  );
}
export { Connect } from "./youtube";
export function Subscription() {
  const { state } = useStudio();
  return (
    <Split>
      <Stack>
        <Art caption="Workspace access" title="Free preview" />
        <Card>
          <h2>Subscription</h2>
          <p>No active billing or payment method. Prices are illustrative.</p>
          <Go href="/pricing">Compare plans</Go>
        </Card>
      </Stack>
      <Card>
        <h2>This tab</h2>
        <ListRow>
          Saved ideas<b>{state.saved.length}</b>
        </ListRow>
        <ListRow>
          Script versions<b>{state.draft.versions.length}</b>
        </ListRow>
        <ListRow>
          Watchlist<b>{state.watch.length}</b>
        </ListRow>
      </Card>
    </Split>
  );
}
