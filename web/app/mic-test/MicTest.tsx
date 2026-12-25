"use client";

import { useEffect, useRef, useState } from "react";
import { listenFor, Mic } from "../../components/Mic";

export function MicTest() {
  const [status, setStatus] = useState("");
  const [clips, setClips] = useState<{ spoke: boolean; text: string; seconds: number }[]>([]);
  const mic = useRef<Mic | null>(null);
  useEffect(() => () => mic.current?.close(), []);

  async function start() {
    setStatus("Loading");
    mic.current = await Mic.open();
    if (!mic.current) return setStatus("The microphone was refused or not found");
    await mic.current.listen({
      onStart: () => setStatus("Hearing a voice"),
      onEnd: async samples => {
        setStatus("Listening");
        if (!samples) return;
        const heard = await listenFor(samples, [], "");
        setClips(c => [...c, { ...heard, seconds: samples.length / 16000 }]);
      },
    });
    setStatus("Listening");
  }

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-8 text-xl">
      <h1 className="text-4xl">Microphone test</h1>
      <p>Wear headphones in a quiet room. Do ten coughs or loud breaths, note the count, press Clear, then say ten short sentences.</p>
      <p className="flex gap-4">
        <button type="button" className="border px-4 py-2" onClick={start} disabled={status !== ""}>Start</button>
        <button type="button" className="border px-4 py-2" onClick={() => setClips([])}>Clear</button>
        <span role="status" className="py-2">{status}</span>
      </p>
      <p className="text-3xl">Counted as speaking: {clips.filter(c => c.spoke).length}</p>
      <p>Clips sent to Sarvam: {clips.length}</p>
      <ol>
        {clips.map((c, i) => <li key={i}>{c.spoke ? `Spoke: ${c.text}` : "Not speech"} ({c.seconds.toFixed(1)}s)</li>)}
      </ol>
    </main>
  );
}
