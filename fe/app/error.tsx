"use client";
import { Button, Panel, Wrap } from "../components/ui";
export default function ErrorView({ reset }: { reset: () => void }) {
  return (
    <Wrap>
      <Panel>
        <h2>Workspace unavailable</h2>
        <p>Check your connection and try again.</p>
        <Button onClick={reset}>Retry</Button>
      </Panel>
    </Wrap>
  );
}
