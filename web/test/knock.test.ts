import { expect, test } from "vitest";
import { knock, KNOCKS } from "../lib/knock";

test("the headphone check knocks on the left, then on the right, and never together", () => {
  const sound = knock(48000), last = (k: number) => KNOCKS[k].at + sound.length / 48000;
  expect(KNOCKS.map(k => Math.sign(k.side))).toEqual([-1, 1]);
  expect(last(0)).toBeLessThan(KNOCKS[1].at);
});
test("the knock is soft and ends in silence", () => {
  const sound = knock(48000);
  expect(Math.max(...sound.map(Math.abs))).toBeLessThan(0.35);
  expect(Math.max(...sound.map(Math.abs))).toBeGreaterThan(0.08);
  expect(Math.max(...sound.slice(-200).map(Math.abs))).toBeLessThan(0.002);
});
