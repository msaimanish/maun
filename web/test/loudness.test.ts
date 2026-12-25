import { expect, test } from "vitest";
import { gainFor } from "../lib/loudness";
const RATE = 24000;
/** A tone, then as much silence. */
const tone = (size: number) => Float32Array.from({ length: RATE * 2 }, (_, i) => (i < RATE ? size * Math.sin(i / 10) : 0));
const loudness = (s: Float32Array) => Math.sqrt(s.slice(0, RATE).reduce((n, x) => n + x * x, 0) / RATE);

test("quiet and loud clips end up as loud as the recorded ones, ignoring pauses", () => {
  for (const size of [0.05, 0.6]) {
    const clip = tone(size);
    expect(loudness(clip) * gainFor(clip, RATE)).toBeCloseTo(0.1, 2);
  }
});
test("a clip with one sharp peak is never pushed into distortion", () => {
  const clip = tone(0.02);
  clip[5000] = 0.8;
  expect(0.8 * gainFor(clip, RATE)).toBeLessThanOrEqual(0.9);
});
test("silence stays silence", () => expect(gainFor(new Float32Array(RATE), RATE)).toBe(1));
