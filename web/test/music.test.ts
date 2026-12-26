import { expect, test } from "vitest";
import { hasMusic, music, MUSIC_RATE, MUSIC_SECONDS } from "../lib/music";
import type { Scene } from "../lib/game";
import type { View } from "../lib/tale";

const sides = await music();
const loudness = (s: Float32Array) => Math.sqrt(s.reduce((n, x) => n + x * x, 0) / s.length);
const at = (scene: Scene, more: Partial<View> = {}) => hasMusic({ state: { scene } as View["state"], waiting: false, over: false, ...more });

test("it stays far quieter than his voice", () => {
  for (const side of sides) {
    expect(side).toHaveLength(MUSIC_RATE * MUSIC_SECONDS);
    expect(loudness(side)).toBeGreaterThan(0.004);
    expect(loudness(side)).toBeLessThan(0.025); // his voice is matched to 0.1
    expect(side.reduce((most, x) => Math.max(most, Math.abs(x)), 0)).toBeLessThan(0.1);
  }
});
test("it loops without a click", () => {
  for (const side of sides) {
    let jump = 0;
    for (let i = 1; i < side.length; i++) jump = Math.max(jump, Math.abs(side[i] - side[i - 1]));
    expect(Math.abs(side[0] - side[side.length - 1])).toBeLessThanOrEqual(jump);
  }
});
test("small speakers can play it too, because some of it is above 200 Hz", () => {
  let low = 0, power = 0, all = 0;
  const soft = 1 - Math.exp((-2 * Math.PI * 200) / MUSIC_RATE);
  for (const x of sides[0]) {
    low += soft * (x - low);
    power += (x - low) ** 2;
    all += x * x;
  }
  expect(power / all).toBeGreaterThan(0.1);
});
test("it plays under his tales and stops for riddles and listening tests", () => {
  expect(at("heads")).toBe(true);
  expect(at("heads", { waiting: true })).toBe(false);
  for (const scene of ["whisper", "rhyme", "grief"] as Scene[]) {
    expect(at(scene)).toBe(false);
    expect(at(scene, { waiting: true })).toBe(false);
  }
  expect(at("freed", { waiting: true, over: true })).toBe(true);
});
