import { next, ruleFor, start, type Event, type Scene, type State } from "./game";
import { dealGrief } from "./grief";
import { linesFor } from "./story";
import { dealWhisper } from "./whisper";

export type Player = {
  prepare(lineId: string): void;
  /** Resolves when the line ends or is stopped. It comes from the line's own place unless told otherwise. */
  play(lineId: string, pos?: string): Promise<void>;
  stop(): void;
};

/** What the player can touch. Everything is a clip ID from the story. */
export type Cards = { test: "whisper" | "grief"; shown: string[]; target: string; repeated: boolean };
export type Choice = { test: Cards["test"]; shown: string[]; target: string; picked: string };

export type View = {
  state: State;
  /** The line being spoken, or the last one spoken. */
  line: string | null;
  /** He has finished speaking, and it's the player's turn. */
  waiting: boolean;
  /** He is reacting to what the player just did, so nothing counts against them. */
  reacting: boolean;
  /** Set during the two touch scenes. */
  cards: Cards | null;
  /** The first choice in each test. These also measure how well the voice performs. */
  choices: Choice[];
  /** The last line has been spoken. */
  over: boolean;
};

type Cue = { id: string; pos?: string };

const LAUGHS = ["r1", "r2", "r3"];
const GRIEF_PLACES = ["left", "front", "right"];
const TAUNTS = [{ at: 4000, line: "f8" }, { at: 8000, line: "f9" }];
const SILENCE_WINS = 12_000;

function deal(scene: Scene): Cards | null {
  if (scene === "whisper") return { test: scene, ...dealWhisper(), repeated: false };
  if (scene !== "grief") return null;
  const cards = dealGrief();
  return { test: scene, shown: cards.map(c => c.clip), target: cards.find(c => c.emotion === "sad")!.clip, repeated: false };
}

/** Everything he says in a scene before it's the player's turn. */
function cuesFor(scene: Scene, cards: Cards | null): Cue[] {
  const lines: Cue[] = linesFor(scene).map(l => ({ id: l.id }));
  if (scene === "whisper") return [...lines.slice(0, -1), { id: cards!.target }, ...lines.slice(-1)];
  if (scene === "grief") return cards!.shown.map((id, i) => ({ id, pos: GRIEF_PLACES[i] }));
  if (scene === "attack") return [...lines, { id: "b1" }]; // a saved line, until he can use the player's own words
  if (scene === "finalRiddle") return lines.filter(l => !TAUNTS.some(t => t.line === l.id));
  return lines;
}

/** Tells the story: plays each scene's lines, stops for events, reacts to them and carries on. */
export class Tale {
  view: View = { state: start(), line: null, waiting: false, reacting: false, cards: null, choices: [], over: false };
  private closed = false;
  private visit = 0; // goes up whenever a scene starts, including when an act starts again
  private turn = 0; // goes up with every event, so replies about an earlier moment can be ignored
  private reaction: string | null = null;
  private laughs = 0;
  private wake = () => {};

  constructor(private voice: Player, private onChange: (view: View) => void) {}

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
    this.show({ state: after, waiting: false, reacting: this.reaction !== null, ...(moved && { cards: null }) });
    this.voice.stop();
    this.wake();
  }

  /** Call when a voice starts. Returns a mark for heard(), or null when speaking is allowed. */
  listening(): number | null {
    const rule = ruleFor(this.view.state.scene);
    return !this.view.reacting && (rule === "silent" || rule === "touch") ? this.turn : null;
  }

  /** Call when that voice turns out to be the player's. It counts only if nothing has happened since. */
  heard(mark: number | null) {
    if (mark !== null && mark === this.turn) this.send({ type: "spoke" });
  }

  /** Call when a voice starts. Returns a mark for answered(), or null when no answer is wanted. */
  answering(): number | null {
    return !this.view.reacting && ruleFor(this.view.state.scene) === "speak" ? this.turn : null;
  }

  /** Call when the answer has been judged. */
  answered(mark: number | null, ok: boolean) {
    if (mark !== null && mark === this.turn) this.send({ type: "answered", ok });
  }

  /** The player touched a word or a figure. */
  touch(picked: string) {
    const { cards, waiting, choices } = this.view;
    if (!cards || !waiting || !cards.shown.includes(picked)) return;
    const { test, shown, target } = cards;
    // If the act starts again they hear new clips, but only the first choice is fair to count.
    if (!choices.some(c => c.test === test)) this.show({ choices: [...choices, { test, shown, target, picked }] });
    this.send({ type: "touched", correct: picked === target });
  }

  /** Plays the whispered word once more. */
  repeat() {
    const { cards, waiting } = this.view;
    if (!waiting || cards?.test !== "whisper" || cards.repeated) return;
    this.show({ cards: { ...cards, repeated: true } });
    void this.voice.play(cards.target);
  }

  /** Ends the line being spoken. Only the developer keys use this. */
  skip() {
    this.voice.stop();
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
        if (cues[i + 1]) this.voice.prepare(cues[i + 1].id);
        await this.say(cues[i]);
        // If the player interrupted, he reacts and then says the same line again.
        if (this.reaction) await this.react();
        else i++;
      }
      if (!here()) continue;
      if (scene === "won" || scene === "lost") return this.show({ over: true });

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

  /** The last riddle: he taunts twice, and twelve seconds of silence win. */
  private async holdSilence() {
    const asked = performance.now();
    const turn = this.turn;
    const quietUntil = async (ms: number) => {
      const quiet = () => !this.closed && this.turn === turn;
      if (quiet()) await this.rest(asked + ms - performance.now());
      return quiet();
    };
    this.show({ waiting: true });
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
    this.show({ line: id });
    await this.voice.play(id, pos);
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
