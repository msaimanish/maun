import { expect, test } from "vitest";
import { middle, Sharpness, sharper } from "../lib/speed";

test("one slow frame doesn't count against a smooth screen", () => {
  expect(middle([16, 17, 240, 16, 17])).toBe(17);
});
test("the slower the screen, the fewer pixels are drawn, down to a limit", () => {
  expect(sharper(1.5, 21, 1)).toBeCloseTo(1.35);
  expect(sharper(1.5, 40, 0.8)).toBeCloseTo(0.98, 1);
  expect(sharper(1.5, 200, 0.8)).toBeCloseTo(0.9);
  expect(sharper(1.05, 40, 1)).toBe(1);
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
  run(s, 16.7, 60);
  expect(s.ratio).toBeGreaterThan(1);
});
test("it doesn't keep trying on a computer that can't manage", () => {
  const s = new Sharpness(1.5);
  let raised = 0;
  for (let i = 0; i < 40; i++) {
    const before = s.ratio;
    run(s, s.ratio > 1 ? 24 : 16.7, 5);
    if (s.ratio > before) raised++;
  }
  expect(raised).toBeLessThanOrEqual(2);
  expect(s.ratio).toBe(1);
});
test("the camera effects go only when fewer pixels weren't enough", () => {
  const s = new Sharpness(1.5);
  const changes = run(s, 40, 12);
  expect(changes[0]).toBe("size");
  expect(changes).toContain("effects");
  expect(s.ratio).toBe(0.8);
});
