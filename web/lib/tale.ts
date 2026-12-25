import { next, ruleFor, start, type Event, type State } from "./game";
import { linesFor } from "./story";

export type Player = {
  prepare(lineId: string): void;
  /** Resolves when the line ends or is stopped. */
  play(lineId: string): Promise<void>;
  stop(): void;
};

export type View = {
  state: State;
  /** The line being spoken, or the last one spoken. */
  line: string | null;
  /** He has finished speaking, and it's the player's turn. */
  waiting: boolean;
  /** He is reacting to what the player just did, so nothing counts against them. */
  reacting: boolean;
};

const LAUGHS = ["r1", "r2", "r3"];

/** Tells the story: plays each scene's lines, stops for events, reacts to them and carries on. */
export class Tale {
  view: View = { state: start(), line: null, waiting: false, reacting: false };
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
    if (after.scene !== before.scene || restarted) this.visit++;
    this.reaction = this.reactionTo(event, before, after, restarted);
    this.show({ state: after, waiting: false, reacting: this.reaction !== null });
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
      const lines = linesFor(scene).map(l => l.id);
      const here = () => !this.closed && this.visit === visit;

      for (let i = 0; i < lines.length && here(); ) {
        if (lines[i + 1]) this.voice.prepare(lines[i + 1]);
        await this.say(lines[i]);
        // If the player interrupted, he reacts and then says the same line again.
        if (this.reaction) await this.react();
        else i++;
      }
      if (!here()) continue;
      if (scene === "won" || scene === "lost") return;

      const rule = ruleFor(scene);
      if (scene !== "finalRiddle" && (rule === "silent" || rule === "none")) {
        this.send({ type: "done" });
      } else {
        this.show({ waiting: true });
        await new Promise<void>(r => { this.wake = r; });
      }
    }
  }

  private async react() {
    const line = this.reaction;
    this.reaction = null;
    if (line && !this.closed) await this.say(line);
    this.show({ reacting: false });
  }

  private async say(line: string) {
    this.show({ line });
    await this.voice.play(line);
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
