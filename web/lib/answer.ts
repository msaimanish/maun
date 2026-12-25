const LONGEST_SECONDS = 28; // Saaras takes at most 30
const RATE = 16000;

/** Joins what the player says into one answer. Short pauses don't end it, and coughs don't start it. */
export class AnswerClip {
  private parts: Float32Array[] = [];
  private pause: ReturnType<typeof setTimeout> | undefined;
  private limit: ReturnType<typeof setTimeout> | undefined;
  private talking = false;
  private hurried = false;

  /**
   * @param quietMs how long to wait after a voice stops. The detector has already waited 600 ms by then.
   * @param cut asks the microphone to hand over what it has, mid-sentence. It should lead to voiceEnded().
   */
  constructor(private done: (samples: Float32Array) => void, private quietMs = 900, private cut: () => void = () => {}) {}

  voiceStarted() {
    clearTimeout(this.pause);
    this.talking = true;
    this.limit ??= setTimeout(() => this.finishNow(), LONGEST_SECONDS * 1000);
  }

  /** The clip is null if it was too short to be speech. */
  voiceEnded(samples: Float32Array | null) {
    const { hurried } = this;
    this.talking = this.hurried = false;
    if (samples) this.parts.push(samples);
    if (!this.parts.length) return this.clear();
    clearTimeout(this.pause);
    if (hurried) this.finish();
    else this.pause = setTimeout(() => this.finish(), this.quietMs);
  }

  /** The player tapped Done, or has talked for as long as we can take. */
  finishNow() {
    if (this.talking) {
      this.hurried = true;
      this.cut();
    } else if (this.parts.length) {
      this.finish();
    }
  }

  clear() {
    clearTimeout(this.pause);
    clearTimeout(this.limit);
    this.limit = undefined;
    this.talking = this.hurried = false;
    this.parts = [];
  }

  private finish() {
    const all = new Float32Array(this.parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of this.parts) {
      all.set(p, at);
      at += p.length;
    }
    this.clear();
    this.done(all.slice(0, LONGEST_SECONDS * RATE));
  }
}
