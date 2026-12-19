"use client";

import { useEffect, useState } from "react";
import { Button } from "../ui";
import { Card, Chip, Fields, ListRow, Stack } from "./system";
import { parseTrendsCsv, researchUrl } from "./research-data";

const kinds = ["Creator note", "Audience question", "Newsletter", "RSS feed", "Licensed source"] as const;
type Source = { id: string; title: string; kind: string; url: string; note: string };
type Trends = ReturnType<typeof parseTrendsCsv>;

export function ResearchSources({ channel, useTopic }: { channel: string; useTopic: (topic: string) => void }) {
  const key = "ts:research:" + channel;
  const [sources, setSources] = useState<Source[]>([]);
  const [trends, setTrends] = useState<Trends>();
  const [error, setError] = useState("");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) setSources(JSON.parse(saved));
    } catch {
      setError("Saved research could not be read.");
    }
  }, [key]);

  function save(next: Source[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setSources(next);
      setError("");
      return true;
    } catch {
      setError("Research could not be saved in this browser.");
      return false;
    }
  }
  return (
    <>
      <Card>
        <Stack>
          <h2>Google Trends</h2>
          <p>Import an English Interest over time CSV. Values show relative search interest on a 0–100 scale.</p>
          <a href="https://trends.google.com/trends/explore" target="_blank" rel="noreferrer">Open Google Trends</a>
          <label>
            Interest over time CSV
            <input type="file" accept=".csv,text/csv" onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setTrends(undefined);
              try {
                if (file.size > 1024 * 1024) throw Error("Choose a CSV under 1 MiB.");
                setTrends(parseTrendsCsv(await file.text()));
                setError("");
              } catch (error) {
                setError((error as Error).message);
              }
            }} />
          </label>
          {trends && (
            <>
              <p>{trends.points.length} periods · Latest {trends.period.toLowerCase()} {trends.points.at(-1)?.date}</p>
              {trends.topics.map((topic, index) => (
                <ListRow key={index}>
                  <span>{topic} · {trends.points.at(-1)?.values[index]}</span>
                  <Chip onClick={() => useTopic(topic.slice(0, 100))}>Use as idea topic</Chip>
                </ListRow>
              ))}
              <details>
                <summary>Compare the latest 12 periods</summary>
                <div style={{ overflowX: "auto" }}>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">{trends.period}</th>
                        {trends.topics.map((topic, index) => <th scope="col" key={index}>{topic}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {trends.points.slice(-12).map(({ date, values }, index) => (
                        <tr key={index}>
                          <th scope="row">{date}</th>
                          {values.map((value, column) => <td key={column}>{value}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </Stack>
      </Card>
      <Card>
        <Stack>
          <h2>Creator research</h2>
          <p>Keep notes and links you have permission to use. Saved research stays in this browser for the selected channel.</p>
          <form onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const fields = new FormData(form);
            const title = String(fields.get("title")).trim();
            const rawUrl = String(fields.get("url")).trim();
            const url = rawUrl ? researchUrl(rawUrl) : "";
            if (!title || url === null) {
              setError("Enter a title and, if supplied, a valid HTTP or HTTPS link.");
              return;
            }
            if (sources.length >= 50) {
              setError("Remove a source before adding another.");
              return;
            }
            if (save([{ id: crypto.randomUUID(), title, url, kind: String(fields.get("kind")), note: String(fields.get("note")).trim() }, ...sources]))
              form.reset();
          }}>
            <Fields>
              <label>Source type<select name="kind">{kinds.map((kind) => <option key={kind}>{kind}</option>)}</select></label>
              <label>Title<input name="title" required maxLength={100} /></label>
              <label>Source URL<input name="url" type="url" maxLength={500} /></label>
              <label>What did you learn?<textarea name="note" maxLength={1000} /></label>
              <Button>Save source</Button>
            </Fields>
          </form>
          {sources.map((source) => (
            <ListRow key={source.id}>
              <div>
                {researchUrl(source.url) ? <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a> : source.title}
                <small>{source.kind}</small>
                {source.note && <p>{source.note}</p>}
              </div>
              <div>
                <Chip onClick={() => useTopic(source.title)}>Use as idea topic</Chip>
                <Chip onClick={() => save(sources.filter(({ id }) => id !== source.id))}>Remove</Chip>
              </div>
            </ListRow>
          ))}
        </Stack>
      </Card>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
