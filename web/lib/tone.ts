/** How dark and how bright a clip sounds, in decibels against the clip as a whole. */
export function toneOf(samples: Float32Array, rate: number): { low: number; high: number } {
  const soft = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  const a = soft(250), b = soft(3000);
  let l1 = 0, l2 = 0, h1 = 0, h2 = 0, low = 0, high = 0, all = 0;
  for (const x of samples) {
    l1 += a * (x - l1);
    l2 += a * (l1 - l2);
    h1 += b * (x - h1);
    h2 += b * (h1 - h2);
    low += l2 * l2;
    high += (x - h2) ** 2;
    all += x * x;
  }
  if (!all) return USUAL;
  const db = (part: number) => 10 * Math.log10(part / all + 1e-9);
  return { low: db(low), high: db(high) };
}

/** Betaal's usual tone: the middle value of his story lines. */
export const USUAL = { low: -5, high: -10.9 };
const MOST = 4.5;

/** How far to turn the bass and treble of a clip, in decibels, so every line sounds like the same man in the same place. */
export function toneFix(samples: Float32Array, rate: number): { low: number; high: number } {
  const has = toneOf(samples, rate), fix = (to: number, from: number) => Math.min(MOST, Math.max(-MOST, (to - from) * 0.8));
  return { low: fix(USUAL.low, has.low), high: fix(USUAL.high, has.high) };
}

/** The echo of a night forest: short, soft and dark. Left and right differ, so it surrounds the player. */
export function forestEcho(rate: number, random = Math.random): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const side = () => {
    const out = new Float32Array(Math.round(rate * 1.1));
    let dull = 0, power = 0;
    for (let i = Math.round(rate * 0.012); i < out.length; i++) {
      const t = i / rate;
      dull += (0.42 - 0.3 * Math.min(1, t)) * (random() * 2 - 1 - dull); // it loses its brightness as it fades
      out[i] = dull * Math.exp(-t / 0.19) * Math.min(1, (out.length - i) / (rate * 0.05));
      power += out[i] ** 2;
    }
    return out.map(x => x / Math.sqrt(power));
  };
  return [side(), side()];
}
