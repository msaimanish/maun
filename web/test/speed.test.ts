import { expect, test } from "vitest";
import { middle, sharper } from "../lib/speed";

test("one slow frame doesn't count against a smooth screen", () => {
  expect(middle([16, 17, 240, 16, 17])).toBe(17);
});
test("the slower the screen, the fewer pixels are drawn, down to a limit", () => {
  expect(sharper(1.5, 21, 1)).toBeCloseTo(1.35);
  expect(sharper(1.5, 40, 0.8)).toBeCloseTo(0.98, 1);
  expect(sharper(1.5, 200, 0.8)).toBeCloseTo(0.9);
  expect(sharper(1.05, 40, 1)).toBe(1);
});
