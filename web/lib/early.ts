const RATE = 16000;
const LEAD_IN = 0.3; // seconds kept from before the voice, so the first word isn't cut

/** Cuts clips while someone is still talking, so Betaal doesn't have to wait for them to finish. */
export class EarlyClips {
  private frames: Float32Array[] = [];
  private spoken = 0; // samples since the voice started
  private sent = 0;
  private speaking = false;
  private confirmed = false;

  /** @param times seconds of voice after which a clip is ready */
  constructor(private times = [0.6, 1.5]) {}

  /** Something that may be a voice has started. */
  start() {
    this.speaking = true;
    this.confirmed = false;
    this.spoken = 0;
    this.sent = 0;
  }

  /** It has lasted long enough to be speech, not a cough. */
  confirm() {
    this.confirmed = true;
  }

  stop() {
    this.speaking = false;
    this.frames = [];
  }

  /** Give it every piece of sound. Returns everything said so far when it's time to check. */
  add(frame: Float32Array): Float32Array | null {
    this.frames.push(frame);
    if (!this.speaking) {
      while (this.frames.length > (LEAD_IN * RATE) / frame.length) this.frames.shift();
      return null;
    }
    this.spoken += frame.length;
    if (!this.confirmed || this.sent >= this.times.length || this.spoken < this.times[this.sent] * RATE) return null;
    this.sent++;
    const clip = new Float32Array(this.frames.reduce((n, f) => n + f.length, 0));
    let at = 0;
    for (const f of this.frames) {
      clip.set(f, at);
      at += f.length;
    }
    return clip;
  }
}
