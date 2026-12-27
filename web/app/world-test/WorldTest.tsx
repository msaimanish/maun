"use client";

import { useEffect, useRef, useState } from "react";
import { Voice } from "../../components/Voice";
import type { World } from "../../components/world/World";
import type { HomeView } from "../../lib/home";
import { CLOSED } from "../../lib/lips";
import { CHAINS } from "../../lib/staging";
import { lineById } from "../../lib/story";

const LINES = [...CHAINS.flat().map(l => (l === "grief" ? "grief_0_sad" : l)), "r1", "q1"];

const VIEWS: HomeView[] = ["gate", "menu", "begin", "quick", "second", "chapters", "settings", "leaving"];

export function WorldTest() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const voice = useRef<Voice | null>(null);
  const [line, setLine] = useState("");
  const [home, setHome] = useState<HomeView | "">("");
  const [torches, setTorches] = useState(3);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let gone = false;
    void Promise.all([import("../../components/world/World"), import("../../components/world/people").then(p => p.loadPeople())]).then(async ([{ World }, people]) => {
      if (gone) return;
      const made = await World.open(canvas.current!, { people, picture: { graphics: "auto", brightness: 1, calm: false }, mouth: () => voice.current?.mouth() ?? CLOSED, onMen() {}, onPeople() {} }, () => gone);
      if (gone) return made?.dispose();
      Object.assign(window, { world: (world.current = made) });
    }).catch(e => setProblem(String(e)));
    void import("../../components/world/betaal").then(({ HOLD }) => Object.assign(window, { hold: HOLD })); // to adjust his grip from the console
    return () => {
      gone = true;
      world.current?.dispose();
      voice.current?.close();
      voice.current = null;
    };
  }, []);
  useEffect(() => {
    world.current?.show({ line: line || null, torches, stirred: false, speaking: line !== "", lit: line.startsWith("grief") ? 1 : null, home: home || null });
  }, [line, torches, home]);

  return (
    <main className="relative h-dvh">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <div className="absolute left-2 top-2 flex gap-2 text-sm">
        <select value={line} onChange={e => setLine(e.target.value)} className="bg-black">
          <option value="">Opening</option>
          {LINES.map(l => <option key={l} value={l}>{l}: {lineById(l).en.slice(0, 50)}</option>)}
        </select>
        <select value={home} onChange={e => setHome(e.target.value as HomeView | "")} className="bg-black">
          <option value="">Not home</option>
          {VIEWS.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
        <button type="button" onClick={() => setTorches(t => (t + 3) % 4)}>Torches: {torches}</button>
        <button type="button" disabled={!line} onClick={() => void (voice.current ??= new Voice()).play(line)}>Speak</button>
        <span role="alert">{problem}</span>
      </div>
    </main>
  );
}
