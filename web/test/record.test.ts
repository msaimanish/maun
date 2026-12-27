import { expect, test, vi } from "vitest";
import { next, start, type State } from "../lib/game";
import { putOut, recordStore, sayRecord } from "../lib/record";

const spoke = (s: State) => next(s, { type: "spoke" });

test("it counts every torch he puts out, even the last one", () => {
  const first = start("full", "heads"), second = spoke(first), third = spoke(second), again = spoke(third), twice = spoke(again);
  expect([putOut(first, second), putOut(second, third), putOut(third, again), putOut(again, twice)]).toEqual([1, 1, 1, 1]);
  expect(putOut(twice, next(twice, { type: "done" }))).toBe(0); // the tale went on
  expect(putOut(first, first)).toBe(0);
});
test("an answer without a reason costs a torch, and a word heard well gives one back", () => {
  const asked = start("full", "headsRiddle"), weak = next(asked, { type: "answered", ok: false });
  expect(putOut(asked, weak)).toBe(1);
  expect(putOut(weak, next(weak, { type: "touched", correct: true }))).toBe(0);
});

const box = (stored: string | null = null) => ({ getItem: vi.fn(() => stored), setItem: vi.fn() });
test("the best night is the one that cost the fewest torches", () => {
  const store = box(), record = recordStore(() => store);
  expect(record.get()).toEqual({});
  record.add("full", 3);
  record.add("full", 5);
  record.add("second", 1);
  expect(record.get()).toEqual({ full: 3, second: 1 });
  record.add("full", 0);
  expect(store.setItem).toHaveBeenLastCalledWith("maun-record", '{"full":0,"second":1}');
});
test("damaged or missing storage breaks nothing", () => {
  for (const bad of ["{", "7", "null", '{"full":-1,"second":"x","quick":2}']) expect(recordStore(() => box(bad)).get()).toEqual({});
  const none = recordStore(() => { throw new Error("blocked"); });
  none.add("full", 2);
  expect(none.get()).toEqual({ full: 2 });
});
test("it says how the night went, next to the best one before it", () => {
  expect(sayRecord(0, undefined)).toBe("He couldn't put out a single torch.");
  expect(sayRecord(1, undefined)).toBe("He put out one torch.");
  expect(sayRecord(4, 2)).toBe("He put out 4 torches. On your best night it was 2.");
  expect(sayRecord(1, 3)).toBe("He put out one torch. That's your best night yet.");
  expect(sayRecord(2, 2)).toBe("He put out 2 torches, the same as your best night.");
});
