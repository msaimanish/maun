"use client";

import { useEffect, useRef, useState } from "react";
import { AnswerClip } from "../lib/answer";
import type { Answer, Riddle } from "../lib/beliefs";
import { ruleFor, type Rule, type Scene } from "../lib/game";
import { Tale, wordsOf, type Attack, type Choice, type View } from "../lib/tale";
import { Ending } from "./Ending";
import { Grief } from "./Grief";
import { listenFor, Mic, readAnswer } from "./Mic";
import { Theatre } from "./Theatre";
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

/** Null means today's plays are used up, or we couldn't ask. The game still runs, but he can't hear. */
async function startPlay(): Promise<string | null> {
  try {
    const reply = await fetch("/api/play", { method: "POST", body: JSON.stringify({ mode: "full" }) });
    return ((await reply.json()) as { playId?: string }).playId ?? null;
  } catch {
    return null;
  }
}

/** Tells us which clip the player touched. If it's lost, the game doesn't mind. */
async function saveChoice(playId: string | null, choice: Choice) {
  if (!playId) return;
  await fetch("/api/choice", { method: "POST", keepalive: true, body: JSON.stringify({ playId, ...choice }) }).catch(() => {});
}

/** His attack, made from the player's two answers. Null if there's nothing to go on or it takes too long, so he uses a saved line. */
async function findAttack(playId: string, first: Answer | null, second: Answer): Promise<Attack | null> {
  if (!first?.belief || !second.belief) return null;
  const answers = { earlier: first.belief, now: second.belief, saidEarlier: first.english, saidNow: second.english };
  try {
    const reply = await fetch("/api/attack", { method: "POST", body: JSON.stringify({ playId, ...answers }), signal: AbortSignal.timeout(30_000) });
    const attack = (await reply.json()) as Partial<Attack>;
    return reply.ok && attack.audio ? (attack as Attack) : null;
  } catch {
    return null;
  }
}

const RIDDLES: Partial<Record<Scene, Riddle>> = { headsRiddle: "heads", suitorsRiddle: "suitors", defence: "defence" };

type Game = { tale: Tale; voice: Voice; mic?: Mic; answer?: AnswerClip };

export function Stage() {
  const [view, setView] = useState<View | null>(null);
  const [mic, setMic] = useState<"unasked" | "asking" | "on" | "off">("unasked");
  const [full, setFull] = useState(false); // no calls left today, so nothing can be heard
  const [hearing, setHearing] = useState("loading the speech detector"); // shown only while developing
  const [stirred, setStirred] = useState(false); // a voice has started, and the torches feel it
  const [answering, setAnswering] = useState(false); // the player is part-way through an answer
  const [thinking, setThinking] = useState(false); // he's judging the player's answer
  const [flat, setFlat] = useState(false); // this browser can't draw the 3D world
  const [pointed, setPointed] = useState<number | null>(null); // the grieving man under the pointer
  const game = useRef<Game | null>(null);

  async function begin() {
    if (game.current) return;
    const voice = new Voice(); // before any waiting, because phones only allow sound during the tap
    const play = startPlay();
    void play.then(id => setFull(id === null));
    let saved = 0;
    const tale = new Tale(voice, now => {
      setView(now);
      for (; saved < now.choices.length; saved++) {
        const choice = now.choices[saved];
        void play.then(id => saveChoice(id, choice));
      }
    });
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
    let judging = false;
    let first: Answer | null = null; // to compare with their second
    let overHim = false; // the voice began while he was still asking, so it may be his own echo
    const answer = (mine.answer = new AnswerClip(async samples => {
      const from = answerMark;
      const riddle = RIDDLES[tale.view.state.scene];
      const mayBeHim = overHim;
      overHim = false;
      setAnswering(false);
      if (from === null || from !== tale.answering() || !riddle) return;
      judging = true;
      setThinking(true);
      const recent = voice.recentLines(6 + samples.length / 16000);
      const id = (await play) ?? "";
      const his = mayBeHim ? await listenFor(samples, recent, id) : null;
      const answer = his && !his.spoke && !his.failed ? null : await readAnswer(samples, riddle, id, wordsOf(tale.view)?.en);
      judging = false;
      setThinking(false);
      // With no words in it, keep listening rather than call it a weak answer.
      if (!answer || (!answer.ok && !answer.english)) return setHearing("no answer in that");
      setHearing(`${answer.ok ? "a reason" : "no reason"}. "${answer.english}" Belief: ${answer.belief ?? "none"}`);
      if (riddle === "heads") first = answer;
      if (riddle === "suitors") tale.expect(findAttack(id, first, answer));
      tale.answered(from, answer.ok);
    }, 900, () => void opened?.cut()));
    const check = async (samples: Float32Array) => {
      const from = mark;
      // Once he has reacted, or the scene has moved on, the rest of the sentence doesn't matter.
      if (from === null || from !== tale.listening()) return;
      setHearing("asking Sarvam");
      const recent = voice.recentLines(6 + samples.length / 16000);
      const { spoke, text } = await listenFor(samples, recent, (await play) ?? "");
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
        const wanted = judging ? null : tale.answering();
        if (wanted !== answerMark) {
          answer.clear(); // left over from an earlier question
          overHim = false;
          setAnswering(false);
        }
        answerMark = wanted;
        if (wanted === null) return;
        overHim ||= !tale.view.waiting;
        answer.voiceStarted();
      },
      onEarly: samples => {
        if (answerMark !== null) setAnswering(true);
        void check(samples);
      },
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

  const speaking = view !== null && view.line !== null && !view.waiting && !view.musing && !view.over;
  const theatre = !flat && (
    <Theatre
      moment={{
        line: view?.line ?? null, torches: view?.state.torches ?? 3, stirred: stirred && !view?.reacting, speaking,
        lit: view?.cards?.test !== "grief" ? null : speaking ? view.cards.shown.indexOf(view.line!) : pointed,
      }}
      onFail={() => setFlat(true)}
    />
  );

  if (!view) {
    return (
      <main className="stage" data-torches={3} data-flat={flat}>
        {theatre}
        <Opening onBegin={begin} asking={mic === "asking"} />
        {flat && <Torches lit={3} />}
      </main>
    );
  }

  const words = wordsOf(view);
  const rule = ruleFor(view.state.scene);
  // Typed answers come in a later task, so without a microphone the tale can't pass a riddle yet.
  const stuck = mic === "off" && view.waiting && rule === "speak";
  const { cards } = view;
  // Showing the whispered word would give the answer away.
  const secret = view.line !== null && view.line === cards?.target && cards.test === "whisper";

  const instruction =
    thinking ? "He is weighing your answer"
    : view.state.scene === "intro" ? "Listen. The silence begins with his first tale."
    : rule === "silent" && mic === "off" ? "Your microphone is off, so you're free to speak"
    : rule === "silent" && full ? "He has heard enough voices today, so you're free to speak"
    : view.state.scene === "grief" && view.waiting ? "Touch the one whose grief is real. Don't speak."
    : INSTRUCTIONS[rule];

  return (
    <main className="stage" data-torches={view.state.torches} data-flat={flat}>
      {theatre}
      <div className="words">
        {view.over && <Ending won={view.state.scene === "won"} choices={view.choices} />}
        {words && !secret && !view.over && (
          <>
            <p className="hindi" lang="hi">{words.hi}</p>
            <p className="english">{words.en}</p>
          </>
        )}
        {cards?.test === "whisper" && view.waiting && (
          <Whisper cards={cards} onTouch={id => game.current?.tale.touch(id)} onRepeat={() => game.current?.tale.repeat()} />
        )}
        {answering && rule === "speak" && !view.reacting && (
          <button type="button" className="done" onClick={() => game.current?.answer?.finishNow()}>Done</button>
        )}
      </div>
      {cards?.test === "grief" && (
        <Grief
          cards={cards} speaking={view.waiting ? null : view.line} ready={view.waiting}
          onPoint={setPointed} onTouch={id => game.current?.tale.touch(id)}
        />
      )}
      <p className="rule" role="status">
        {stuck ? "He needs to hear your answer. Allow the microphone, then reload the page." : view.reacting ? "" : instruction}
      </p>
      <Torches lit={view.state.torches} stirred={stirred && !view.reacting} />
      {DEVELOPING && <p className="debug">Microphone {mic}. Heard: {hearing}</p>}
    </main>
  );
}

function Opening({ onBegin, asking }: { onBegin: () => void; asking: boolean }) {
  return (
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
        <li>The game saves which words and figures you touch, to measure the voices. It never saves who you are.</li>
      </ul>
    </div>
  );
}
