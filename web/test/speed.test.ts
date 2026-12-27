import { expect, test } from "vitest";
import { fitting, late, middle, Sharpness, sharper } from "../lib/speed";

test("one slow frame doesn't count against a smooth screen", () => {
  expect(middle([16, 17, 240, 16, 17])).toBe(17);
});
test("the slower the screen, the fewer pixels are drawn, down to a limit", () => {
  expect(sharper(1.5, 21, 1)).toBeCloseTo(1.35);
  expect(sharper(1.5, 40, 0.8)).toBeCloseTo(0.98, 1);
  expect(sharper(1.5, 200, 0.8)).toBeCloseTo(0.9);
  expect(sharper(1.05, 40, 1)).toBe(1);
});

test("frames that keep missing their turn count, even when most of them don't", () => {
  expect(late([16.7, 16.7, 33.3, 16.7])).toBe(0.25);
  const s = new Sharpness(1.5);
  for (let i = 0; i < 90; i++) s.frame(i % 4 ? 16.7 : 33.3);
  expect(s.ratio).toBeLessThan(1.5);
});
test("it starts at a sharpness this computer can manage", () => {
  expect(fitting(3, 1, 1.5)).toBe(1.5);
  expect(fitting(9, 1, 1.5)).toBeCloseTo(1); // almost half of each frame stays free, for the page and for busier scenes
  expect(fitting(11, 1, 1.5)).toBeLessThan(0.9);
  expect(fitting(80, 1, 1.5)).toBe(0.8);
});

const run = (s: Sharpness, ms: number, seconds: number) => {
  const changes = [];
  for (let t = 0; t < seconds * 1000; t += ms) changes.push(s.frame(ms));
  return changes.filter(Boolean);
};
test("a busy moment doesn't leave the picture blurry for good", () => {
  const s = new Sharpness(1.5);
  run(s, 40, 6);
  expect(s.ratio).toBeLessThan(1);
  const low = s.ratio;
  run(s, 16.7, 60);
  expect(s.ratio).toBeGreaterThan(low);
});
test("it doesn't keep trying on a computer that can't manage", () => {
  const s = new Sharpness(1.5);
  let raised = 0;
  for (let i = 0; i < 40; i++) {
    const before = s.ratio;
    run(s, s.ratio > 0.85 ? 33.3 : 16.7, 5);
    if (s.ratio > before) raised++;
  }
  expect(raised).toBeLessThanOrEqual(2);
  expect(s.ratio).toBeLessThan(0.9);
});
test("the camera effects go only when fewer pixels weren't enough", () => {
  const s = new Sharpness(1.5);
  const changes = run(s, 40, 12);
  expect(changes[0]).toBe("size");
  expect(changes).toContain("effects");
  expect(s.ratio).toBe(0.8);
});
