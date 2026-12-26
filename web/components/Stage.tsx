"use client";

import { useEffect, useRef, useState } from "react";
import { AnswerClip } from "../lib/answer";
import type { Answer, Riddle } from "../lib/beliefs";
import { progress } from "../lib/chapters";
import { ruleFor, type Mode, type Scene } from "../lib/game";
import { keepsake } from "../lib/keepsake";
import { hasMusic } from "../lib/music";
import { named, type Language } from "../lib/story";
import { CLOSED } from "../lib/lips";
import { Tale, wordsOf, type Attack, type Choice, type View } from "../lib/tale";
import { AnswerBox, TemptingBox } from "./AnswerBox";
import { Ending } from "./Ending";
import { Grief } from "./Grief";
import { listenFor, Mic, readAnswer } from "./Mic";
import { Opening } from "./Opening";
import { QuickEnding } from "./Quick";
import { Settings, useSettings } from "./Settings";
import { Theatre } from "./Theatre";
import { Torches } from "./Torches";
import { Voice } from "./Voice";
import { Whisper } from "./Whisper";

const DEVELOPING = process.env.NODE_ENV === "development";
const ENDINGS: Partial<Record<Scene, string>> = {
  won: "Your silence won", lost: "Betaal flew back to his tree", freed: "Betaal walks beside you now",
};

/** Null means today's plays are used up, or we couldn't ask. The game still runs, but he can't hear. */
async function startPlay(mode: Mode): Promise<string | null> {
  try {
    const reply = await fetch("/api/play", { method: "POST", body: JSON.stringify({ mode }) });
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
async function findAttack(playId: string, first: Answer | null, second: Answer, language: Language): Promise<Attack | null> {
  if (!first?.belief || !second.belief) return null;
  const answers = { earlier: first.belief, now: second.belief, saidEarlier: first.english, saidNow: second.english };
  try {
    const reply = await fetch("/api/attack", { method: "POST", body: JSON.stringify({ playId, language, ...answers }), signal: AbortSignal.timeout(30_000) });
    const attack = (await reply.json()) as Partial<Attack>;
    return reply.ok && attack.audio ? (attack as Attack) : null;
  } catch {
    return null;
  }
}

const RIDDLES: Partial<Record<Scene, Riddle>> = {
  headsRiddle: "heads", suitorsRiddle: "suitors", defence: "defence", quickHeads: "quickHeads", quickSuitors: "quickSuitors",
  promiseRiddle: "promise",
};

type Game = {
  tale: Tale; voice: Voice; mic?: Mic; answer?: AnswerClip;
  /** Judges an answer that was typed. */
  type?: (text: string) => void;
  /** Asks for the microphone and starts listening. */
  hear?: () => Promise<void>;
  /** The player gave up on the microphone question. */
  skipMic?: () => void;
};

export function Stage() {
  const [view, setView] = useState<View | null>(null);
  const [mic, setMic] = useState<"unasked" | "asking" | "on" | "off">("unasked");
  const [full, setFull] = useState(false); // no calls left today, so nothing can be heard
  const [hearing, setHearing] = useState("loading the speech detector"); // shown only while developing
  const [stirred, setStirred] = useState(false); // a voice has started, and the torches feel it
  const [answering, setAnswering] = useState(false); // the player is part-way through an answer
  const [thinking, setThinking] = useState(false); // he's judging the player's answer
  const [typedScene, setTypedScene] = useState<Scene | null>(null); // where they chose to type, with the microphone on
  const [echoIn, setEchoIn] = useState<Scene | null>(null); // where he last heard himself through the speakers
  const [offline, setOffline] = useState(false);
  const [flat, setFlat] = useState(false); // this browser can't draw the 3D world
  const [pointed, setPointed] = useState<number | null>(null); // the grieving man under the pointer
  const [beliefs, setBeliefs] = useState<string[]>([]); // what he has learned, for the ending card
  const game = useRef<Game | null>(null);
  const choosing = useRef(false); // the settings are open
  const remembered = useRef<Answer | null>(null); // the last belief they gave, which he brings up on the second night
  const [language, setLanguage] = useState<Language>("hi"); // what he speaks in this game
  const { voices, forest, music, words: shown, large, language: wanted } = useSettings();

  /** Starts a night, or a chapter of one. */
  async function begin(mode: Mode, language: Language = wanted, from?: Scene) {
    if (game.current) return;
    setLanguage(language);
    if (mode !== "second" || from) setBeliefs([]); // the second night adds to what he learned on the first
    const voice = new Voice(language); // before any waiting, because phones only allow sound during the tap
    voice.setVolume(voices, forest, music);
    const play = startPlay(mode);
    let saved = 0;
    const tale = new Tale(voice, now => {
      setView(now);
      progress.reach(now.state.scene);
      if (from) return; // someone who has heard the clips before would spoil the results
      for (; saved < now.choices.length; saved++) {
        const choice = now.choices[saved];
        void play.then(id => saveChoice(id, named(choice, language)));
      }
    }, mode, from);
    const mine: Game = { tale, voice };
    game.current = mine;
    const current = () => game.current === mine;
    void play.then(id => { if (current()) setFull(id === null); });

    let judging = false;
    let first: Answer | null = null; // to compare with their second
    /** Judges an answer. He may still be talking when a voice starts, so "hear" can check it isn't his own echo. */
    const judge = async (said: Float32Array | string, from: number | null, hear?: (id: string) => Promise<boolean>) => {
      const riddle = RIDDLES[tale.view.state.scene];
      if (judging || from === null || from !== tale.answering() || !riddle) return;
      judging = true;
      setThinking(true);
      const id = (await play) ?? "";
      const answer = !hear || (await hear(id)) ? await readAnswer(said, riddle, id, wordsOf(tale.view, language)?.en) : null;
      judging = false;
      if (!current()) return;
      setThinking(false);
      // With no words in the sound, keep listening rather than call it a weak answer. Typing "hmm" is an answer, though.
      if (!answer || (typeof said !== "string" && !answer.ok && !answer.english)) return setHearing("no answer in that");
      setHearing(`${answer.ok ? "a reason" : "no reason"}. "${answer.english}" Belief: ${answer.belief ?? "none"}`);
      const { belief } = answer;
      if (belief && riddle !== "defence") setBeliefs(was => [...was, belief]);
      if (riddle === "heads" || riddle === "quickHeads") first = answer;
      if (riddle === "suitors" || riddle === "quickSuitors") tale.expect(findAttack(id, first ?? remembered.current, answer, language));
      if (riddle === "promise") tale.expect(findAttack(id, remembered.current, answer, language));
      else if (riddle !== "defence" && answer.belief) remembered.current = answer;
      tale.answered(from, answer.ok);
    };
    mine.type = text => void judge(text, tale.answering());

    const listen = (opened: Mic) => {
      let mark: number | null = null;
      let answerMark: number | null = null;
      let overHim = false; // the voice began while he was still asking, so it may be his own echo
      const answer = (mine.answer = new AnswerClip(samples => {
        const mayBeHim = overHim;
        overHim = false;
        setAnswering(false);
        const recent = voice.recentLines(6 + samples.length / 16000);
        void judge(samples, answerMark, mayBeHim ? async id => {
          const { spoke, failed, echo } = await listenFor(samples, recent, id, language);
          if (echo && current()) setEchoIn(tale.view.state.scene);
          return spoke || Boolean(failed);
        } : undefined);
      }, 900, () => void opened.cut()));
      const check = async (samples: Float32Array) => {
        const from = mark;
        // Once he has reacted, or the scene has moved on, the rest of the sentence doesn't matter.
        if (from === null || from !== tale.listening()) return;
        setHearing("asking Sarvam");
        const recent = voice.recentLines(6 + samples.length / 16000);
        const { spoke, text, echo } = await listenFor(samples, recent, (await play) ?? "", language);
        if (!current()) return;
        if (echo) setEchoIn(tale.view.state.scene);
        setHearing(spoke ? `words: ${text}` : "no words from you");
        if (!spoke) return;
        setStirred(false); // the rest of this sentence can't cost another torch
        tale.heard(from);
      };
      const lose = () => {
        if (!current()) return;
        answer.clear();
        setAnswering(false);
        setStirred(false);
        setMic("off");
      };
      opened.onLost(lose);
      opened.listen({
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
        lose();
      });
    };

    mine.hear = async () => {
      setMic("asking");
      let skipped = false;
      const skip = new Promise<null>(resolve => {
        mine.skipMic = () => {
          skipped = true;
          resolve(null);
        };
      });
      const asked = Mic.open().then(opened => {
        if (opened && (skipped || !current())) opened.close(); // they moved on while the question was up
        return skipped || !current() ? null : opened;
      });
      const opened = await Promise.race([asked, skip]);
      if (!current()) return;
      setMic(opened ? "on" : "off");
      if (!opened) return;
      mine.mic = opened;
      listen(opened); // the detector loads during the intro, when nothing the player says can count
    };

    // Quick Play never asks for the microphone. The player can turn it on when he wants an answer.
    if (mode === "quick") setMic("off");
    else await mine.hear();
    if (current()) void tale.run();
  }

  function end() {
    const old = game.current;
    game.current = null;
    old?.answer?.clear();
    old?.tale.close();
    old?.voice.close();
    old?.mic?.close();
  }

  function home() {
    end();
    setView(null);
    setThinking(false);
    setAnswering(false);
    setTypedScene(null);
    setMic("unasked");
  }

  /** From Quick Play into the full tale, or from the first night into the second. */
  function goOn(mode: Mode) {
    end();
    setView(null);
    setThinking(false);
    setAnswering(false);
    void begin(mode, language);
  }

  useEffect(() => end, []);
  useEffect(() => game.current?.voice.setVolume(voices, forest, music), [voices, forest, music]);
  const playing = view !== null && hasMusic(view);
  useEffect(() => game.current?.voice.playMusic(playing), [playing, view?.state.mode]);

  useEffect(() => {
    const onHide = () => {
      if (document.hidden) game.current?.tale.pause();
      else if (!choosing.current) game.current?.tale.resume();
    };
    const onLine = () => setOffline(!navigator.onLine);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", onLine);
    window.addEventListener("offline", onLine);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", onLine);
      window.removeEventListener("offline", onLine);
    };
  }, []);

  useEffect(() => {
    if (!DEVELOPING) return;
    const onKey = (e: KeyboardEvent) => {
      const tale = game.current?.tale;
      if (!tale || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLTextAreaElement) return;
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
      mouth={() => game.current?.voice.mouth() ?? CLOSED}
      onFail={() => setFlat(true)}
    />
  );

  const options = (
    <Settings
      flat={flat}
      onOpen={() => {
        choosing.current = true;
        game.current?.tale.pause();
      }}
      onClose={() => {
        choosing.current = false;
        game.current?.tale.resume();
      }}
    />
  );

  if (!view) {
    return (
      <main className="stage" data-torches={3} data-flat={flat} data-large={large}>
        {theatre}
        {options}
        <Opening onBegin={mode => void begin(mode)} onChapter={({ mode, from }) => void begin(mode, wanted, from)} asking={mic === "asking"} onSkipMic={() => game.current?.skipMic?.()} />
        {flat && <Torches lit={3} />}
      </main>
    );
  }

  const words = wordsOf(view, language);
  const rule = ruleFor(view.state.scene);
  const { scene } = view.state;
  const quick = view.state.mode === "quick";
  const typing = view.waiting && (mic !== "on" || typedScene === scene);
  const { cards } = view;
  const keep = view.over ? keepsake(scene, beliefs, view.attack?.en ?? null) : null;
  // Showing the whispered word would give the answer away.
  const secret = view.line !== null && view.line === cards?.target && cards.test === "whisper";

  // Betaal gives the rules himself. This only says what the player couldn't know.
  const notice =
    offline ? "You're offline. He'll go on when you're back."
    : thinking ? "He is weighing your answer"
    : view.over || quick ? ""
    : scene === "finalRiddle" && mic !== "on" ? "He can't hear you, but he sees what you type."
    : rule === "silent" && mic !== "on" ? "Your microphone is off, so you're free to speak"
    : rule === "silent" && full ? "He has heard enough voices today, so you're free to speak"
    : rule === "silent" && echoIn === scene ? "Put on headphones. He can hear himself."
    : scene === "grief" && view.waiting ? "Touch the one whose grief is real."
    : "";

  return (
    <main className="stage" data-torches={view.state.torches} data-flat={flat} data-large={large} data-words={shown}>
      {theatre}
      {options}
      <div className="words">
        {view.over && (quick
          ? <QuickEnding words={words} own={view.attack !== null} language={language} keep={keep} onFull={() => goOn("full")} />
          : <Ending title={ENDINGS[scene] ?? ""} choices={view.choices} language={language} keep={keep} onHome={home} onSecondNight={scene === "won" ? () => goOn("second") : undefined} />)}
        {words && !secret && !view.over && (
          <>
            {words.said && <p className="said" lang={language}>{words.said}</p>}
            <p className="english" data-spoken={!words.said}>{words.en}</p>
          </>
        )}
        {cards?.test === "whisper" && view.waiting && (
          <Whisper cards={cards} language={language} onTouch={id => game.current?.tale.touch(id)} onRepeat={() => game.current?.tale.repeat()} />
        )}
        {typing && rule === "speak" && (
          <AnswerBox
            key={scene} busy={thinking || mic === "asking"} onAnswer={text => game.current?.type?.(text)}
            onSpeak={mic === "on" ? () => setTypedScene(null) : quick ? () => void game.current?.hear?.() : undefined}
          />
        )}
        {view.waiting && !typing && rule === "speak" && !answering && !thinking && (
          <button type="button" className="again" onClick={() => setTypedScene(scene)}>Type instead</button>
        )}
        {typing && scene === "finalRiddle" && <TemptingBox onTyped={() => game.current?.tale.heard(game.current.tale.listening())} />}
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
        {view.reacting ? "" : notice}
      </p>
      <Torches lit={view.state.torches} stirred={stirred && !view.reacting} />
      {DEVELOPING && <p className="debug">Microphone {mic}. Heard: {hearing}</p>}
    </main>
  );
}
