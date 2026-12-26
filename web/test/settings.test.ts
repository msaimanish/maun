import { beforeEach, expect, test, vi } from "vitest";
import { DEFAULTS, parse, settingsStore } from "../lib/settings";

const box = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
};
let storage: ReturnType<typeof box>;
beforeEach(() => { storage = box(); });

test("a new player gets the defaults", () => {
  expect(parse(null)).toEqual(DEFAULTS);
  expect(settingsStore(() => storage).get()).toEqual(DEFAULTS);
});
test("settings that are broken or out of range can't break the game", () => {
  expect(parse("{oops")).toEqual(DEFAULTS);
  expect(parse("null")).toEqual(DEFAULTS);
  expect(parse('{"voices":9,"forest":-1,"music":"loud","brightness":"x","graphics":"ultra","camera":3,"words":"tamil","large":"yes"}'))
    .toEqual({ ...DEFAULTS, voices: 1, forest: 0 });
});
test("his voice can never be turned off, because the game is nothing without it", () => {
  expect(parse('{"voices":0}').voices).toBeGreaterThan(0);
});
test("a change is kept for next time, and everyone listening is told", () => {
  const store = settingsStore(() => storage), told = vi.fn();
  const stop = store.subscribe(told);
  store.set({ graphics: "fast", large: true });
  expect(told).toHaveBeenCalledTimes(1);
  expect(settingsStore(() => storage).get()).toEqual({ ...DEFAULTS, graphics: "fast", large: true });
  stop();
  store.set({ large: false });
  expect(told).toHaveBeenCalledTimes(1);
});
test("settings still work in a browser that won't store anything", () => {
  const store = settingsStore(() => { throw new Error("blocked"); });
  store.set({ forest: 0.2 });
  expect(store.get().forest).toBe(0.2);
});
test("the same object comes back until something changes", () => {
  const store = settingsStore(() => storage);
  expect(store.get()).toBe(store.get());
});
