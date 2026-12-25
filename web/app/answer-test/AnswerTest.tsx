"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, readAnswer } from "../../components/Mic";
import { AnswerClip } from "../../lib/answer";
import type { Answer, Riddle } from "../../lib/beliefs";
import { lineById } from "../../lib/story";

const RIDDLES: { riddle: Riddle; line: string }[] = [
  { riddle: "heads", line: "h10" }, { riddle: "suitors", line: "s9" }, { riddle: "defence", line: "b1" },
];

export function AnswerTest() {
  const [status, setStatus] = useState("");
  const [riddle, setRiddle] = useState<Riddle>("heads");
  const [answers, setAnswers] = useState<(Answer & { riddle: Riddle; seconds: number })[]>([]);
  const mic = useRef<Mic | null>(null);
  const clip = useRef<AnswerClip | null>(null);
  const asked = useRef<Riddle>("heads");
  useEffect(() => () => {
    clip.current?.clear();
    mic.current?.close();
  }, []);

  function choose(r: Riddle) {
    clip.current?.clear();
    asked.current = r;
    setRiddle(r);
  }

  async function start() {
    setStatus("Loading");
    const opened = (mic.current = await Mic.open());
    if (!opened) return setStatus("The microphone was refused or not found");
    const answer = (clip.current = new AnswerClip(async samples => {
      const to = asked.current;
      setStatus("Reading your answer");
      const began = performance.now();
      const read = await readAnswer(samples, to, "");
      setAnswers(a => [...a, { ...read, riddle: to, seconds: (performance.now() - began) / 1000 }]);
      setStatus("Listening");
    }, 900, () => void opened.cut()));
    await opened.listen({
      onStart: () => {
        setStatus("Hearing you");
        answer.voiceStarted();
      },
      onEnd: samples => answer.voiceEnded(samples),
    });
    setStatus("Listening");
  }

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-8 text-xl">
      <h1 className="text-4xl">What he understands</h1>
      <p>Answer each riddle three ways: in Hindi, in Telugu and in English. Then count the beliefs that are what you meant. Seven of nine passes.</p>
      {RIDDLES.map(({ riddle: r, line }) => (
        <label key={r} className="block">
          <input type="radio" name="riddle" checked={riddle === r} onChange={() => choose(r)} /> {lineById(line).en}
        </label>
      ))}
      <p className="flex gap-4">
        <button type="button" className="border px-4 py-2" onClick={start} disabled={status !== ""}>Start</button>
        <button type="button" className="border px-4 py-2" onClick={() => clip.current?.finishNow()}>Done</button>
        <span role="status" className="py-2">{status}</span>
      </p>
      <ol className="list-decimal space-y-4 pl-8">
        {answers.map((a, i) => (
          <li key={i}>
            {a.english || "Nothing was heard, or the check failed"}
            <br />Belief: {a.belief ?? "none"}
            <br />{a.ok ? "He accepts it" : "He asks for a reason"} ({a.riddle}, {a.seconds.toFixed(1)}s)
          </li>
        ))}
      </ol>
    </main>
  );
}
