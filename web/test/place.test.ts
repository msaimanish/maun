import { expect, test } from "vitest";
import { place } from "../lib/place";
import { story } from "../lib/story";
const distance = (pos: string) => Math.hypot(...place(pos));

// The listener faces down the z axis: below 0 is in front, above 0 is behind.
test("positions are where their names say", () => {
  expect(place("behindLeft")[0]).toBeLessThan(0);
  expect(place("behindLeft")[2]).toBeGreaterThan(0);
  expect(place("behindRight")[0]).toBeGreaterThan(0);
  expect(place("left")[0]).toBeLessThan(0);
  expect(place("front")[2]).toBeLessThan(0);
  expect(place("back")[2]).toBeGreaterThan(0);
  expect(distance("far")).toBeGreaterThan(distance("back"));
});
test("an unknown position is a mistake, not silence", () => {
  expect(() => place("above")).toThrow();
});
test("every story line has a real position", () => {
  for (const l of story) expect(() => place(l.pos), l.id).not.toThrow();
});
