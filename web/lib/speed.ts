/** The time of a typical frame, in milliseconds. A hiccup or two makes no difference. */
export const middle = (frames: number[]) => [...frames].sort((a, b) => a - b)[frames.length >> 1];

/** How many pixels to draw for each point on the screen, so that a frame fits in a sixtieth of a second. */
export const sharper = (now: number, frame: number, least: number) =>
  Math.max(least, now * Math.min(0.9, Math.max(0.6, Math.sqrt(17 / frame))));

/** Picks how sharp the picture is, from how long the frames take. */
export class Sharpness {
  private frames: number[] = [];
  private calm = 0; // how many smooth stretches there have been in a row
  private tries = 2; // each step up may show as a stumble, so there are only a few
  constructor(readonly full: number, public ratio = full) {}

  /** Give it every frame's milliseconds. It says when the size has changed, or when the effects have to go. */
  frame(ms: number): "size" | "effects" | null {
    if (this.frames.push(ms) < 45) return null;
    const typical = middle(this.frames);
    this.frames = [];
    if (typical < 20) {
      if (this.ratio >= this.full || !this.tries || ++this.calm < 12) return null;
      this.calm = 0;
      this.tries--;
      this.ratio = Math.min(this.full, this.ratio * 1.3);
      return "size";
    }
    this.calm = 0;
    const verySlow = typical > 27, least = verySlow ? 0.8 : 1;
    if (this.ratio <= least) return verySlow ? "effects" : null;
    this.ratio = sharper(this.ratio, typical, least);
    return "size";
  }
}
