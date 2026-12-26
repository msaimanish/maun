"use client";

import { useState, type FormEvent } from "react";
import { wilson, type Results, type Row } from "../../lib/stats";
import { EVERY_LANGUAGE, LANGUAGES, meaningOf, wordOf, type Language } from "../../lib/story";

const percent = (n: number) => `${Math.round(n * 100)}%`;
const score = ({ right, total, low, high }: Omit<Row, "name" | "mistakenFor">) => `${right} of ${total} (${percent(low)} to ${percent(high)})`;

function nameOf(id: string, language: Language): string {
  if (!id.startsWith("grief_")) return language === "en" ? wordOf(id, "en") : `${wordOf(id, language)} (${meaningOf(id, language)})`;
  const [, voice, feeling] = id.split("_");
  return `Voice ${Number(voice) + 1}, ${feeling}`;
}

function Test({ title, guessing, rows, language }: { title: string; guessing: string; rows: Row[]; language: Language }) {
  const right = rows.reduce((n, r) => n + r.right, 0), total = rows.reduce((n, r) => n + r.total, 0);
  const [low, high] = wilson(right, total);
  return (
    <section>
      <h3>{title}</h3>
      {total === 0 ? <p>No players have reached this test yet.</p> : (
        <>
          <p><strong>{score({ right, total, low, high })}</strong> chose correctly. Guessing gets {guessing}.</p>
          <table>
            <thead><tr><th>Clip</th><th>Recognised</th><th>Mistaken for</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.name}>
                  <td>{nameOf(r.name, language)}</td>
                  <td>{score(r)}</td>
                  <td>{Object.entries(r.mistakenFor).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${nameOf(id, language)}: ${n}`).join("; ") || "Nothing"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

export function Report() {
  const [results, setResults] = useState<Record<Language, Results> | null>(null);
  const [problem, setProblem] = useState("");

  async function open(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const key = String(new FormData(e.currentTarget).get("key"));
    setProblem("");
    try {
      const reply = await fetch("/api/report", { headers: { authorization: `Bearer ${key}` } });
      if (reply.ok) setResults(await reply.json());
      else setProblem(reply.status === 404 ? "That key isn't right." : "The results couldn't be read. Try again in a minute.");
    } catch {
      setProblem("The results couldn't be read. Check your connection, then try again.");
    }
  }

  return (
    <main className="report">
      <h1>What players heard</h1>
      {results ? (
        <>
          <p>Each range shows where the true rate probably lies, 95% of the time. Fewer players make it wider.</p>
          {EVERY_LANGUAGE.map(language => (
            <section key={language}>
              <h2>In {LANGUAGES[language].name}</h2>
              <Test title="The whispered word" guessing="1 in 6 (17%)" rows={results[language].whisper} language={language} />
              <Test title="The rhyming word, on the second night" guessing="1 in 6 (17%)" rows={results[language].rhyme} language={language} />
              <Test title="The real grief" guessing="1 in 3 (33%)" rows={results[language].grief} language={language} />
            </section>
          ))}
        </>
      ) : (
        <form onSubmit={open}>
          <label htmlFor="key">Report key</label>
          <input id="key" name="key" type="password" autoComplete="off" required />
          <button type="submit">Open the report</button>
          <p role="alert">{problem}</p>
        </form>
      )}
    </main>
  );
}
