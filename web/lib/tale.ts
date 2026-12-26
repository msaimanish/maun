import { isEnd, next, ruleFor, start, type Event, type Mode, type Scene, type State } from "./game";
import { dealGrief } from "./grief";
import type { Kind } from "./attack";
import { lineById, linesFor, saidIn, type Language } from "./story";
import { dealRhyme, dealWhisper } from "./whisper";

export type Player = {
  prepare(lineId: string): void;
  /** Resolves when the line ends or is stopped, with false if there was no sound. It comes from the line's own place unless told otherwise. */
  play(lineId: string, pos?: string): Promise<boolean | void>;
  /** The same, for a line that was performed just now. */
  playData(base64Mp3: string, pos: string, words: string): Promise<void>;
  /** Wind and footsteps, while the King is walking. */
  walk(on: boolean): void;
  stop(): void;
  /** Holds everything where it is, until resume(). */
  pause(): void;
  resume(): void;
};

/** What the player can touch. Everything is a clip ID from the story. */
export type Cards = { test: "whisper" | "grief"; shown: string[]; target: string; repeated: boolean };
export type Choice = { test: Cards["test"]; shown: string[]; target: string; picked: string };

/** A line made from the player's own two answers. "said" is empty when he's speaking English, because "en" already has it. */
export type Attack = { said: string; en: string; audio: string; voice: "performed" | "fast"; kind: Kind };

export type View = {
  state: State;
  /** The line being spoken, or the last one spoken. */
  line: string | null;
  /** He has finished speaking, and it's the player's turn. */
  waiting: boolean;
  /** He is reacting to what the player just did, so nothing counts against them. */
  reacting: boolean;
  /** He's walking and thinking up his attack. */
  musing: boolean;
  /** His attack in the player's own words, or null while there isn't one. */
  attack: Attack | null;
  /** Set during the two touch scenes. */
  cards: Cards | null;
  /** The first choice in each test. These also measure how well the voice performs. */
  choices: Choice[];
  /** The last line has been spoken. */
  over: boolean;
};

type Cue = { id: string; pos?: string };

const LAUGHS = ["r1", "r2", "r3"];
const SAVED_ATTACKS = ["b1", "b2"];
/** Scenes that use lines from elsewhere in the story. */
const BORROWED: Partial<Record<Scene, string[]>> = {
  quickIntro: ["i1", "i4"], quickHeads: ["z1"], quickSuitors: ["z2"], rhyme: ["k1", "k2", "m1", "w2"],
};
const GRIEF_PLACES = ["left", "front", "right"];
const TAUNTS = [{ at: 4000, line: "f8" }, { at: 8000, line: "f9" }];
const SILENCE_WINS = 12_000;

function deal(scene: Scene): Cards | null {
  if (scene === "whisper") return { test: scene, ...dealWhisper(), repeated: false };
  if (scene === "rhyme") return { test: "whisper", ...dealRhyme(), repeated: false };
  if (scene !== "grief") return null;
  const cards = dealGrief();
  return { test: scene, shown: cards.map(c => c.clip), target: cards.find(c => c.emotion === "sad")!.clip, repeated: false };
}

/** Everything he says in a scene before it's the player's turn. */
function cuesFor(scene: Scene, cards: Cards | null): Cue[] {
  const lines: Cue[] = (BORROWED[scene] ?? linesFor(scene).map(l => l.id)).map(id => ({ id }));
  if (cards?.test === "whisper") return [...lines.slice(0, -1), { id: cards.target }, ...lines.slice(-1)];
  if (scene === "grief") return cards!.shown.map((id, i) => ({ id, pos: GRIEF_PLACES[i] }));
  // A saved line, in case his own attack never comes.
  if (scene === "attack") return [...lines, { id: SAVED_ATTACKS[Math.floor(Math.random() * SAVED_ATTACKS.length)] }];
  if (scene === "finalRiddle") return lines.filter(l => !TAUNTS.some(t => t.line === l.id));
  return lines;
}

/** What he's saying, or said last. His own attack takes the place of a saved one. */
export function wordsOf({ line, attack }: Pick<View, "line" | "attack">, language: Language): { said: string; en: string } | null {
  if (!line) return null;
  if (attack && SAVED_ATTACKS.includes(line)) return { said: attack.said, en: attack.en };
  return { said: language === "en" ? "" : saidIn(line, language), en: lineById(line).en };
}

const FRESH = { line: null, waiting: false, reacting: false, musing: false, attack: null, cards: null, choices: [], over: false };

/** Tells the story: plays each scene's lines, stops for events, reacts to them and carries on. */
export class Tale {
  view: View;
  private paused = false;
  private pauses = 0;
  private coming: Promise<Attack | null> = Promise.resolve(null);
  private closed = false;
  private visit = 0; // goes up whenever a scene starts, including when an act starts again
  private turn = 0; // goes up with every event, so replies about an earlier moment can be ignored
  private reaction: string | null = null;
  private laughs = 0;
  private unheard = new Set<string>(); // clips that couldn't be played
  private wake = () => {};

  constructor(private voice: Player, private onChange: (view: View) => void, mode: Mode = "full", from?: Scene) {
    this.view = { state: start(mode, from), ...FRESH };
  }

  send(event: Event) {
    const before = this.view.state;
    if (this.closed || (event.type === "spoke" && this.view.reacting)) return;
    const after = next(before, event);
    if (after === before) return;
    this.turn++;

    const restarted = event.type === "spoke" && after.restarted;
    const moved = after.scene !== before.scene || restarted;
    if (moved) this.visit++;
    this.reaction = this.reactionTo(event, before, after, restarted);
    this.show({ state: after, waiting: false, musing: false, reacting: this.reaction !== null, ...(moved && { cards: null }) });
    this.voice.stop();
    this.wake();
  }

  /** Call when a voice starts. Returns a mark for heard(), or null when speaking is allowed. */
  listening(): number | null {
    const rule = ruleFor(this.view.state.scene);
    return !this.paused && !this.view.reacting && (rule === "silent" || rule === "touch") ? this.turn : null;
  }

  /** Call when that voice turns out to be the player's. It counts only if nothing has happened since. */
  heard(mark: number | null) {
    if (mark !== null && mark === this.turn) this.send({ type: "spoke" });
  }

  /** Call when a voice starts. Returns a mark for answered(), or null when no answer is wanted. */
  answering(): number | null {
    return !this.paused && !this.view.reacting && ruleFor(this.view.state.scene) === "speak" ? this.turn : null;
  }

  /**
   * His attack is the only line that a player answers with nothing said in between, so they may begin a moment too soon.
   * Give it the mark from listening(). Returns a mark for answered() if their turn has come since.
   */
  carriedOver(mark: number | null): number | null {
    return mark !== null && mark === this.turn - 1 && this.view.state.scene === "defence" && this.view.waiting ? this.answering() : null;
  }

  /** Call when the answer has been judged. */
  answered(mark: number | null, ok: boolean) {
    if (mark !== null && mark === this.turn) this.send({ type: "answered", ok });
  }

  /** His attack is on its way. It must settle by itself, with null if it fails. */
  expect(attack: Promise<Attack | null>) {
    this.coming = attack;
  }

  /** The player touched a word or a figure. */
  touch(picked: string) {
    const { cards, waiting, choices } = this.view;
    if (!cards || !waiting || !cards.shown.includes(picked)) return;
    const { test, shown, target } = cards;
    // If the act starts again they hear new clips, but only the first choice is fair to count.
    // A choice says nothing about the voice if they couldn't hear it.
    const heard = !(test === "whisper" ? [target] : shown).some(id => this.unheard.has(id));
    if (heard && !choices.some(c => c.test === test)) this.show({ choices: [...choices, { test, shown, target, picked }] });
    this.send({ type: "touched", correct: picked === target });
  }

  /** Plays the whispered word once more. */
  repeat() {
    const { cards, waiting } = this.view;
    if (!waiting || cards?.test !== "whisper" || cards.repeated) return;
    this.show({ cards: { ...cards, repeated: true } });
    void this.playClip(cards.target);
  }

  /** Ends the line being spoken. Only the developer keys use this. */
  skip() {
    this.voice.stop();
  }

  /** The player left the page or opened the settings. He waits, and nothing they say meanwhile counts. */
  pause() {
    if (this.paused || this.closed) return;
    this.paused = true;
    this.pauses++;
    this.voice.pause();
    if (this.view.state.scene === "finalRiddle") this.wake(); // the twelve seconds must begin again
  }

  resume() {
    if (!this.paused || this.closed) return;
    this.paused = false;
    this.voice.resume();
  }

  close() {
    this.closed = true;
    this.voice.stop();
    this.wake();
  }

  async run() {
    while (!this.closed) {
      await this.react();
      const visit = this.visit;
      const { scene } = this.view.state;
      const here = () => !this.closed && this.visit === visit;
      const cards = deal(scene);
      this.show({ cards });

      const cues = cuesFor(scene, cards);
      for (let i = 0; i < cues.length && here(); ) {
        if (cues[i].id === "p1") await this.muse(); // "Now it is my turn"
        if (!this.reaction && here()) {
          if (cues[i + 1]) this.voice.prepare(cues[i + 1].id);
          await this.say(cues[i]);
        }
        // If the player interrupted, he reacts and then says the same line again.
        if (this.reaction) await this.react();
        else i++;
      }
      if (!here()) continue;
      if (isEnd(scene)) return this.show({ over: true });

      const rule = ruleFor(scene);
      if (scene === "finalRiddle") {
        await this.holdSilence();
      } else if (rule === "silent" || rule === "none") {
        this.send({ type: "done" });
      } else {
        while (here()) {
          if (this.reaction) await this.react();
          this.show({ waiting: true });
          await this.rest();
        }
      }
    }
  }

  /** Walks on until his attack is ready, or the player speaks. */
  private async muse() {
    const { turn } = this;
    this.voice.walk(true);
    this.show({ musing: true });
    await Promise.race([this.coming.then(attack => attack && this.show({ attack })), this.rest()]);
    if (this.turn === turn) this.show({ musing: false });
  }

  /** The last riddle: he taunts twice, and twelve seconds of silence win. */
  private async holdSilence() {
    const asked = performance.now();
    const { turn, pauses } = this;
    const quietUntil = async (ms: number) => {
      const quiet = () => !this.closed && this.turn === turn && this.pauses === pauses;
      if (quiet()) await this.rest(asked + ms - performance.now());
      return quiet();
    };
    this.show({ waiting: true });
    TAUNTS.forEach(({ line }) => this.voice.prepare(line)); // a slow connection mustn't delay them
    for (const { at, line } of TAUNTS) {
      if (!(await quietUntil(at))) return;
      await this.say({ id: line });
    }
    if (await quietUntil(SILENCE_WINS)) this.send({ type: "silenceHeld" });
  }

  /** Waits for the next event, or for a time if one is given. */
  private rest(ms?: number): Promise<void> {
    return new Promise(resolve => {
      this.wake = resolve;
      if (ms !== undefined) setTimeout(resolve, ms);
    });
  }

  private async react() {
    const line = this.reaction;
    this.reaction = null;
    if (line && !this.closed) await this.say({ id: line });
    this.show({ reacting: false });
  }

  private async say({ id, pos }: Cue) {
    const { attack } = this.view;
    const own = attack && SAVED_ATTACKS.includes(id);
    const line = lineById(own ? SAVED_ATTACKS[0] : id);
    this.voice.walk(line.kind === "walk");
    this.show({ line: line.id });
    if (own) await this.voice.playData(attack.audio, line.pos, attack.said || attack.en);
    else await this.playClip(id, pos);
  }

  private async playClip(id: string, pos?: string) {
    if ((await this.voice.play(id, pos)) === false) this.unheard.add(id);
    else this.unheard.delete(id);
  }

  private reactionTo(event: Event, before: State, after: State, restarted: boolean): string | null {
    switch (event.type) {
      case "spoke":
        if (before.scene === "finalRiddle") return after.scene === "lost" ? null : "x1";
        return restarted ? "o1" : LAUGHS[this.laughs++ % LAUGHS.length];
      case "answered":
        if (before.scene === "defence") return event.ok ? "d1" : "d2";
        return event.ok ? "a1" : "q1";
      case "touched":
        if (before.scene === "grief") return "g1";
        return event.correct ? "t1" : "t2";
      default:
        return null;
    }
  }

  private show(change: Partial<View>) {
    this.view = { ...this.view, ...change };
    if (!this.closed) this.onChange(this.view);
  }
}
