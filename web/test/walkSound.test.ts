import { expect, test } from "vitest";
import { walkSound } from "../lib/walkSound";
const RATE = 24000;

test("wind and footsteps stay far quieter than his voice", () => {
  const sound = walkSound(RATE);
  const loudness = Math.sqrt(sound.reduce((n, x) => n + x * x, 0) / sound.length);
  expect(loudness).toBeGreaterThan(0.002);
  expect(loudness).toBeLessThan(0.025); // his voice is matched to 0.1
  expect(sound.reduce((a, x) => Math.max(a, Math.abs(x)), 0)).toBeLessThan(0.12);
});
test("it loops without a click", () => {
  const sound = walkSound(RATE);
  const jumps = sound.slice(1).map((x, i) => Math.abs(x - sound[i]));
  expect(Math.abs(sound[0] - sound[sound.length - 1])).toBeLessThanOrEqual(jumps.reduce((a, b) => Math.max(a, b), 0));
});
test("the home screen has the wind without the footsteps", () => {
  const loudest = (steps: boolean) => walkSound(RATE, () => 0.9, steps).reduce((a, x) => Math.max(a, Math.abs(x)), 0);
  expect(loudest(false)).toBeLessThan(loudest(true));
});
