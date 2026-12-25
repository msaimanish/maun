"use client";

import { useEffect, useRef, useState } from "react";
import { ruleFor, type Rule } from "../lib/game";
import { lineById, plain } from "../lib/story";
import { Tale, type View } from "../lib/tale";
import { Torches } from "./Torches";
import { Voice } from "./Voice";

const INSTRUCTIONS: Record<Rule, string> = {
  silent: "Stay silent",
  speak: "Speak now",
  touch: "Touch, don't speak",
  none: "",
};
const DEVELOPING = process.env.NODE_ENV === "development";

export function Stage() {
  const [view, setView] = useState<View | null>(null);
  const game = useRef<{ tale: Tale; voice: Voice } | null>(null);

  function begin() {
    if (game.current) return;
    const voice = new Voice();
    const tale = new Tale(voice, setView);
    game.current = { tale, voice };
    void tale.run();
  }

  useEffect(() => () => {
    game.current?.tale.close();
    game.current?.voice.close();
    game.current = null;
  }, []);

  useEffect(() => {
    if (!DEVELOPING) return;
    const onKey = (e: KeyboardEvent) => {
      const tale = game.current?.tale;
      if (!tale || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "s") tale.send({ type: "spoke" });
      if (key === "a") tale.send({ type: "answered", ok: true });
      if (key === "n") {
        const rule = ruleFor(tale.view.state.scene);
        if (!tale.view.waiting) tale.skip();
        else if (rule === "speak") tale.send({ type: "answered", ok: true });
        else if (rule === "touch") tale.send({ type: "touched", correct: true });
        else tale.send({ type: "silenceHeld" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!view) return <Opening onBegin={begin} />;

  const line = view.line ? lineById(view.line) : null;
  const rule = ruleFor(view.state.scene);
  // Answers arrive in a later task, so the public version stops at the first riddle for now.
  const unfinished = !DEVELOPING && view.waiting;

  return (
    <main className="stage" data-torches={view.state.torches}>
      <div className="words">
        {line && (
          <>
            <p className="hindi" lang="hi">{plain(line.text)}</p>
            <p className="english">{line.en}</p>
          </>
        )}
      </div>
      <p className="rule" role="status">
        {unfinished ? "The tale stops here for now. The rest is still being made." : view.reacting ? "" : INSTRUCTIONS[rule]}
      </p>
      <Torches lit={view.state.torches} />
    </main>
  );
}

function Opening({ onBegin }: { onBegin: () => void }) {
  return (
    <main className="stage" data-torches={3}>
      <div className="words opening">
        <h1>Maun</h1>
        <p className="premise">
          You are King Vikram, and a ghost rides on your back. Stay silent while Betaal tells his tales. Answer only when he asks.
        </p>
        <button type="button" onClick={onBegin}>Begin</button>
        <ul>
          <li>Wear headphones. He moves around you.</li>
          <li>The voices are AI-generated.</li>
          <li>This early version doesn&apos;t use your microphone or store anything about you.</li>
        </ul>
      </div>
      <Torches lit={3} />
    </main>
  );
}
