/** How a mouth is held while speaking, from 0 to 1. */
export type Mouth = { open: number; round: number; wide: number };
export const CLOSED: Mouth = { open: 0, round: 0, wide: 0 };

/** The listening tests. Their sound is never changed, and nobody's lips move, so the picture can't give an answer away. */
export const isTestClip = (lineId: string) => /^(word|rhyme|grief)_/.test(lineId);

const between = (x: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * Reads the mouth from the sound of this instant. `spectrum` is in decibels, as an AnalyserNode gives it.
 * A wide-open "aa" is strong around 800 Hz, a smiling "ee" adds strength above 1800 Hz, and a round "oo" has neither.
 */
export function lips(spectrum: Float32Array, rate: number): Mouth {
  const step = rate / 2 / spectrum.length;
  const power = (from: number, to: number) => {
    let sum = 0;
    for (let i = Math.ceil(from / step); i < Math.min(spectrum.length, to / step); i++) sum += 10 ** (spectrum[i] / 10);
    return sum;
  };
  const low = power(180, 520), mid = power(520, 1150), front = power(1800, 3300), hiss = power(4000, 9000);
  const all = low + mid + power(1150, 1800) + front + hiss;
  if (!(all > 0)) return CLOSED;
  const loud = between(10 * Math.log10(all), -50, -30);
  const jaw = between(mid / (low + mid + 1e-12), 0.08, 0.6);
  const bright = 10 * Math.log10((front + 1e-12) / (low + mid + 1e-12));
  // The ranges here and above were measured on 4,000 moments of his recorded lines.
  // For "s" and "sh" the teeth almost meet.
  const teeth = between(hiss / all, 0.25, 0.6);
  return {
    open: loud * (0.22 + 0.78 * jaw) * (1 - 0.8 * teeth),
    round: loud * (1 - jaw) * between(-bright, 12, 20) * (1 - teeth),
    wide: loud * Math.max(teeth * 0.7, (1 - 0.7 * jaw) * between(bright, -11, -2)),
  };
}
