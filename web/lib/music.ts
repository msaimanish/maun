import { ruleFor } from "./game";
import type { View } from "./tale";

/** The music stops for his riddles, so the player can think, and for the listening tests, so they stay fair. */
export const hasMusic = (view: Pick<View, "state" | "waiting" | "over">) => view.over || (!view.waiting && ruleFor(view.state.scene) !== "touch");

export const MUSIC_RATE = 16000, MUSIC_SECONDS = 48;
type Sound = Float32Array<ArrayBuffer>;

/** Notes of a low, uneasy chord: the home note, its flat second and its fifth. Neighbours a hair apart beat slowly against each other. */
const DRONE: [hz: number, size: number, swells: number, side: number][] = [
  [73.4, 1, 3, 0], [73.6, 0.8, 2, 0], [110.1, 0.4, 5, -0.5], [110.3, 0.4, 4, 0.5],
  [146.8, 0.42, 7, 0.3], [147.0, 0.36, 5, -0.3], [155.6, 0.15, 3, 0.7], [220.2, 0.13, 6, -0.7], [293.7, 0.08, 7, 0.6], [311.1, 0.045, 4, -0.8],
];
/** Far temple bells: when, how high, how loud and on which side. */
const BELLS: [at: number, hz: number, size: number, side: number][] = [[6, 294, 1, -0.7], [19.5, 311, 0.7, 0.8], [23, 294, 0.45, 0.5], [37, 220, 0.9, -0.3]];
/** A bell's overtones don't line up as a string's do. That is what makes it a bell. */
const OVERTONES: [times: number, size: number, seconds: number][] = [[0.5, 0.5, 5], [1, 1, 3.8], [1.19, 0.55, 3], [1.56, 0.35, 2.3], [2, 0.5, 1.9], [2.74, 0.25, 1.2], [3.76, 0.14, 0.8]];

/** Adds a pure tone. Turning a point round a circle is far quicker than working out each sine. */
function tone(out: Sound[], hz: number, from: number, count: number, side: number, size: (i: number) => number) {
  const turn = (2 * Math.PI * hz) / MUSIC_RATE, c = Math.cos(turn), s = Math.sin(turn), angle = ((side + 1) * Math.PI) / 4;
  const left = Math.cos(angle), right = Math.sin(angle), length = out[0].length;
  let x = 1, y = 0, loud = 0, next = 0;
  for (let i = 0; i < count; i++) {
    // The size changes slowly, so it's worked out now and then and joined up between.
    if (i % 64 === 0) {
      loud = size(i);
      next = (size(i + 64) - loud) / 64;
    }
    const v = y * (loud + next * (i % 64)), at = (from + i) % length;
    out[0][at] += v * left;
    out[1][at] += v * right;
    const was = x;
    x = x * c - y * s;
    y = was * s + y * c;
  }
}

/** A quiet drone with distant bells, left and right. It's made here, so there is nothing to license, and it loops without a click. `rest` runs between notes, so the picture keeps moving. */
export async function music(rest: () => Promise<void> = async () => {}): Promise<[Sound, Sound]> {
  const length = MUSIC_RATE * MUSIC_SECONDS, out: [Sound, Sound] = [new Float32Array(length), new Float32Array(length)];
  for (const [hz, size, swells, side] of DRONE) {
    await rest();
    const whole = Math.round(hz * MUSIC_SECONDS) / MUSIC_SECONDS; // whole turns, so the end meets the start
    tone(out, whole, 0, length, side, i => size * 0.02 * (0.6 + 0.4 * Math.sin((2 * Math.PI * swells * i) / length + hz)));
  }
  for (const [at, hz, size, side] of BELLS) for (const [times, part, seconds] of OVERTONES) {
    await rest();
    // A bell near the end rings on into the start of the loop.
    tone(out, hz * times, Math.round(at * MUSIC_RATE), Math.round(MUSIC_RATE * seconds * 3), side, i => {
      const t = i / MUSIC_RATE;
      return size * part * 0.013 * Math.min(1, t / 0.012) * Math.exp(-t / seconds) * Math.max(0, 1 - t / (seconds * 3));
    });
  }
  return out;
}
