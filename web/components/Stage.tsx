"use client";

import { useEffect, useRef, useState } from "react";
import { AnswerClip } from "../lib/answer";
import { ruleFor, type Rule } from "../lib/game";
import { lineById, plain } from "../lib/story";
import { Tale, type View } from "../lib/tale";
import { Ending } from "./Ending";
import { Grief } from "./Grief";
import { listenFor, Mic } from "./Mic";
import { Torches } from "./Torches";
import { Voice } from "./Voice";
import { Whisper } from "./Whisper";

const INSTRUCTIONS: Record<Rule, string> = {
  silent: "Stay silent",
  speak: "Speak now",
  touch: "Touch, don't speak",
  none: "",
};
const DEVELOPING = process.env.NODE_ENV === "development";

type Game = { tale: Tale; voice: Voice; mic?: Mic; answer?: AnswerClip };

export function Stage() {
  const [view, setView] = useState<View | null>(null);
  const [mic, setMic] = useState<"unasked" | "asking" | "on" | "off">("unasked");
  const [hearing, setHearing] = useState("loading the speech detector"); // shown only while developing
  const [stirred, setStirred] = useState(false); // a voice has started, and the torches feel it
  const [thinking, setThinking] = useState(false); // he's judging the player's answer
  const game = useRef<Game | null>(null);

  async function begin() {
    if (game.current) return;
    const voice = new Voice(); // before any waiting, because phones only allow sound during the tap
    const tale = new Tale(voice, setView);
    const mine: Game = { tale, voice };
    game.current = mine;
    setMic("asking");
    const opened = await Mic.open();
    if (game.current !== mine) return opened?.close(); // the page closed while the question was up
    if (opened) mine.mic = opened;
    setMic(opened ? "on" : "off");
    void tale.run();

    // The detector loads during the intro, when nothing the player says can count.
    let mark: number | null = null;
    let answerMark: number | null = null;
    const answer = (mine.answer = new AnswerClip(async samples => {
      const from = answerMark;
      if (from === null || from !== tale.answering()) return;
      setThinking(true);
      const { spoke, text } = await listenFor(samples, voice.recentLines(6 + samples.length / 16000));
      setThinking(false);
      setHearing(spoke ? `answer: ${text}` : "no answer in that");
      // Until he can understand answers, more than five words counts as a good one.
      if (spoke) tale.answered(from, text.trim().split(/\s+/).length > 5);
    }));
    const check = async (samples: Float32Array) => {
      const from = mark;
      // Once he has reacted, or the scene has moved on, the rest of the sentence doesn't matter.
      if (from === null || from !== tale.listening()) return;
      setHearing("asking Sarvam");
      const { spoke, text } = await listenFor(samples, voice.recentLines(6 + samples.length / 16000));
      setHearing(spoke ? `words: ${text}` : "no words from you");
      if (!spoke) return;
      setStirred(false); // the rest of this sentence can't cost another torch
      tale.heard(from);
    };
    opened?.listen({
      onStart: () => {
        mark = tale.listening();
        setStirred(mark !== null);
        setHearing(mark === null ? "a voice, but speaking is allowed right now" : "a voice");
        const wanted = tale.answering();
        if (wanted !== answerMark) answer.clear(); // left over from an earlier question
        answerMark = wanted;
        if (wanted !== null) answer.voiceStarted();
      },
      onEarly: check,
      onEnd: samples => {
        setStirred(false);
        if (answerMark !== null) answer.voiceEnded(samples);
        else if (samples) void check(samples);
      },
    }).then(() => setHearing("ready"), e => {
      console.error("The speech detector didn't load:", e);
      setMic("off");
    });
  }

  useEffect(() => () => {
    game.current?.answer?.clear();
    game.current?.tale.close();
    game.current?.voice.close();
    game.current?.mic?.close();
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
        else if (rule === "touch" && tale.view.cards) tale.touch(tale.view.cards.target);
        else tale.send({ type: "silenceHeld" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!view) return <Opening onBegin={begin} asking={mic === "asking"} />;

  const line = view.line ? lineById(view.line) : null;
  const rule = ruleFor(view.state.scene);
  // The public version stops at the first riddle until answers are understood.
  const unfinished = !DEVELOPING && view.waiting && rule === "speak";
  const { cards } = view;
  // Showing the whispered word would give the answer away.
  const secret = view.line !== null && view.line === cards?.target && cards.test === "whisper";

  const instruction =
    thinking ? "He is weighing your answer"
    : view.state.scene === "intro" ? "Listen. The silence begins with his first tale."
    : rule === "silent" && mic === "off" ? "Your microphone is off, so you're free to speak"
    : view.state.scene === "grief" && view.waiting ? "Touch the one whose grief is real. Don't speak."
    : INSTRUCTIONS[rule];

  return (
    <main className="stage" data-torches={view.state.torches}>
      <div className="words">
        {view.over && <Ending won={view.state.scene === "won"} choices={view.choices} />}
        {line && !secret && !view.over && (
          <>
            <p className="hindi" lang="hi">{plain(line.text)}</p>
            <p className="english">{line.en}</p>
          </>
        )}
        {cards?.test === "whisper" && view.waiting && (
          <Whisper cards={cards} onTouch={id => game.current?.tale.touch(id)} onRepeat={() => game.current?.tale.repeat()} />
        )}
        {cards?.test === "grief" && (
          <Grief cards={cards} speaking={view.waiting ? null : view.line} ready={view.waiting} onTouch={id => game.current?.tale.touch(id)} />
        )}
      </div>
      <p className="rule" role="status">
        {unfinished ? "The tale stops here for now. The rest is still being made." : view.reacting ? "" : instruction}
      </p>
      <Torches lit={view.state.torches} stirred={stirred && !view.reacting} />
      {DEVELOPING && <p className="debug">Microphone {mic}. Heard: {hearing}</p>}
    </main>
  );
}

function Opening({ onBegin, asking }: { onBegin: () => void; asking: boolean }) {
  return (
    <main className="stage" data-torches={3}>
      <div className="words opening">
        <h1>Maun</h1>
        <p className="premise">
          You are King Vikram, and a ghost rides on your back. Stay silent while Betaal tells his tales. Answer only when he asks.
        </p>
        <button type="button" onClick={onBegin} disabled={asking}>{asking ? "Allow the microphone" : "Begin"}</button>
        <ul>
          <li>Wear headphones. He moves around you.</li>
          <li>The voices are AI-generated.</li>
          <li>He listens through your microphone. Only clips with a voice in them leave your computer. Sarvam turns them into words, and this game doesn&apos;t store them.</li>
        </ul>
      </div>
      <Torches lit={3} />
    </main>
  );
}
