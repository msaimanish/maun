import { expect, test } from "vitest";
import { isTestClip, lips } from "../lib/lips";
import story from "../story/story.json";
const RATE = 48000, BINS = 1024;

/** The spectrum of a sound with strength at these places: [Hz, decibels]. */
function sound(...peaks: [hz: number, db: number][]) {
  const step = RATE / 2 / BINS;
  return Float32Array.from({ length: BINS }, (_, i) => peaks.reduce((most, [hz, db]) => Math.max(most, db - Math.abs(i * step - hz) / 12), -120));
}
const AA = sound([750, -34], [1200, -40], [2500, -55]), EE = sound([300, -34], [2400, -36], [3000, -40]);
const OO = sound([320, -34], [700, -52], [2300, -75]), SS = sound([6000, -36], [300, -60]);

test("silence closes the mouth", () => {
  expect(lips(new Float32Array(BINS).fill(-Infinity), RATE)).toEqual({ open: 0, round: 0, wide: 0 });
  expect(lips(new Float32Array(BINS).fill(-110), RATE).open).toBe(0);
});
test("aa opens the jaw wider than ee or oo", () => {
  expect(lips(AA, RATE).open).toBeGreaterThan(0.6);
  expect(lips(AA, RATE).open).toBeGreaterThan(1.5 * lips(EE, RATE).open);
  expect(lips(AA, RATE).open).toBeGreaterThan(1.5 * lips(OO, RATE).open);
});
test("ee stretches the lips and oo rounds them", () => {
  expect(lips(EE, RATE).wide).toBeGreaterThan(0.4);
  expect(lips(EE, RATE).round).toBeLessThan(0.1);
  expect(lips(OO, RATE).round).toBeGreaterThan(0.4);
  expect(lips(OO, RATE).wide).toBeLessThan(0.1);
});
test("the teeth almost meet for s", () => expect(lips(SS, RATE).open).toBeLessThan(0.15));
test("every shape stays between 0 and 1", () => {
  for (const s of [AA, EE, OO, SS, new Float32Array(BINS)]) for (const amount of Object.values(lips(s, RATE))) {
    expect(amount).toBeGreaterThanOrEqual(0);
    expect(amount).toBeLessThanOrEqual(1);
  }
});
test("lips stay still for the clips players are tested on, and for no others", () => {
  for (const id of ["word_0", "word_5", "rhyme_3", "grief_1_sad"]) expect(isTestClip(id)).toBe(true);
  for (const id of ["w1", "g1", "i1", "h7", "attack"]) expect(isTestClip(id)).toBe(false);
  expect(JSON.stringify(story)).toContain('"word_0"');
});
