const LONGEST = 28 * 16000; // Saaras takes at most 30 seconds

/** Joins what the player says into one answer. Short pauses don't end it, and coughs don't start it. */
export class AnswerClip {
  private parts: Float32Array[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** @param quietMs how long to wait after a voice stops. The detector has already waited 600 ms by then. */
  constructor(private done: (samples: Float32Array) => void, private quietMs = 900) {}

  voiceStarted() {
    clearTimeout(this.timer);
  }

  /** The clip is null if it was too short to be speech. */
  voiceEnded(samples: Float32Array | null) {
    if (samples) this.parts.push(samples);
    if (!this.parts.length) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.finish(), this.quietMs);
  }

  clear() {
    clearTimeout(this.timer);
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
    this.done(all.slice(0, LONGEST));
  }
}
