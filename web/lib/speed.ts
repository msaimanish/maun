/** The time of a typical frame, in milliseconds. A hiccup or two makes no difference. */
export const middle = (frames: number[]) => [...frames].sort((a, b) => a - b)[frames.length >> 1];

/** The part of the frames that missed their turn on a screen that shows 60 a second. A steady few look worse than one long stop. */
export const late = (frames: number[]) => frames.filter(ms => ms > 22).length / frames.length;

/** How many pixels to draw for each point on the screen, so that a frame fits in a sixtieth of a second. */
export const sharper = (now: number, frame: number, least: number) =>
  Math.max(least, now * Math.min(0.9, Math.max(0.6, Math.sqrt(17 / frame))));

/** The sharpness to start with, from how long one frame took. About a third of a frame costs the same at any size,
 *  and 9 of the 16 milliseconds leave room for the page and for busier scenes. */
export const fitting = (ms: number, at: number, full: number) =>
  Math.min(full, Math.max(0.8, at * Math.sqrt(Math.max(0, (9 / ms - 1 / 3) * 1.5))));

/** Picks how sharp the picture is, from how long the frames take. */
export class Sharpness {
  private frames: number[] = [];
  private calm = 0; // how many smooth stretches there have been in a row
  private tries = 2; // each step up may show as a stumble, so there are only a few
  constructor(readonly full: number, public ratio = full) {}

  /** Give it every frame's milliseconds. It says when the size has changed, or when the effects have to go. */
  frame(ms: number): "size" | "effects" | null {
    if (this.frames.push(ms) < 45) return null;
    const typical = middle(this.frames), missed = late(this.frames);
    this.frames = [];
    if (missed < 0.12) {
      if (this.ratio >= this.full || !this.tries || ++this.calm < 12) return null;
      this.calm = 0;
      this.tries--;
      this.ratio = Math.min(this.full, this.ratio * 1.15);
      return "size";
    }
    this.calm = 0;
    const verySlow = missed > 0.3, least = verySlow ? 0.8 : 1;
    if (this.ratio <= least) return verySlow ? "effects" : null;
    this.ratio = sharper(this.ratio, Math.max(typical, 22), least);
    return "size";
  }
}
