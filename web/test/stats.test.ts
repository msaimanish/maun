import { expect, test } from "vitest";
import { summarise, wilson, type Choice } from "../lib/stats";
test("ranges for the report card", () => {
  const [lo, hi] = wilson(21, 30);
  expect(lo).toBeCloseTo(0.521, 3);
  expect(hi).toBeCloseTo(0.833, 3);
  expect(wilson(0, 0)).toEqual([0, 1]);
});
test("choices are counted per clip, with what they were mistaken for", () => {
  const c = (target: string, picked: string): Choice => ({ test: "grief", target, picked });
  const rows = summarise([c("grief_0_sad", "grief_0_sad"), c("grief_0_sad", "grief_1_angry"), c("grief_2_sad", "grief_2_sad"), { test: "whisper", target: "word_1", picked: "word_1" }], "grief");
  expect(rows.map(r => [r.name, r.right, r.total])).toEqual([["grief_0_sad", 1, 2], ["grief_2_sad", 1, 1]]);
  expect(rows[0].mistakenFor).toEqual({ grief_1_angry: 1 });
});
