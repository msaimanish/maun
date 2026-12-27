/** A knock on wood by each ear, so players can check their headphones before he whispers in one of them. */
export const KNOCKS = [{ at: 0.05, side: -1 }, { at: 1.05, side: 1 }];
const SECONDS = 0.5;

/** Two quick taps on a hollow trunk. */
export function knock(rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.round(SECONDS * rate));
  for (let i = 0; i < out.length; i++) {
    for (const from of [0, 0.17]) {
      const t = i / rate - from;
      if (t < 0) continue;
      out[i] += 0.16 * Math.min(1, t / 0.002) * Math.exp(-t / 0.04) * (Math.sin(2 * Math.PI * 310 * t) + 0.5 * Math.sin(2 * Math.PI * 742 * t) * Math.exp(-t / 0.015));
    }
  }
  return out;
}
