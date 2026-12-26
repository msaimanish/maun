import { expect, test } from "vitest";
import { forestEcho, toneFix, toneOf, USUAL } from "../lib/tone";
const RATE = 24000;
const mix = (...waves: [hz: number, size: number][]) => Float32Array.from({ length: RATE }, (_, i) => waves.reduce((sum, [hz, size]) => sum + size * Math.sin((2 * Math.PI * hz * i) / RATE), 0));

test("a thin clip gets more bass and a dull one more treble", () => {
  const thin = mix([800, 0.1], [6000, 0.08]), dull = mix([120, 0.2], [600, 0.05]);
  expect(toneOf(thin, RATE).low).toBeLessThan(toneOf(dull, RATE).low);
  expect(toneFix(thin, RATE).low).toBeGreaterThan(0);
  expect(toneFix(thin, RATE).high).toBeLessThan(0);
  expect(toneFix(dull, RATE).low).toBeLessThan(0);
  expect(toneFix(dull, RATE).high).toBeGreaterThan(0);
});
test("the change is always small, even for silence", () => {
  for (const clip of [new Float32Array(100), mix([9000, 0.5]), mix([60, 0.5])]) {
    const { low, high } = toneFix(clip, RATE);
    expect(Math.abs(low)).toBeLessThanOrEqual(4.5);
    expect(Math.abs(high)).toBeLessThanOrEqual(4.5);
  }
  expect(toneOf(new Float32Array(100), RATE)).toEqual(USUAL);
});
test("the echo is short, fades away and differs between the ears", () => {
  const [left, right] = forestEcho(RATE);
  const power = (from: number, to: number) => left.slice(from * RATE, to * RATE).reduce((sum, x) => sum + x * x, 0);
  expect(power(0, 1.1)).toBeCloseTo(1, 1);
  expect(power(0.6, 1.1)).toBeLessThan(0.02);
  expect(Math.abs(left.at(-1)!)).toBeLessThan(1e-4);
  expect(left).not.toEqual(right);
});
