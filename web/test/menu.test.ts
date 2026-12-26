import { expect, test, vi } from "vitest";
import { ember } from "../lib/ember";
import { entries, homeView, LAUGH_AT, onEyes, stepTo } from "../lib/home";
import { afterPause } from "../lib/laugh";

const names = (reached: Parameters<typeof entries>[0]) => entries(reached).map(e => e.item);

test("a new player sees the second night, closed, with the reason, and no chapters", () => {
  expect(names([])).toEqual(["begin", "quick", "second", "settings", "about"]);
  const second = entries([]).find(e => e.item === "second")!;
  expect(second.closed).toBe(true);
  expect(second.about).toMatch(/win the first/i);
});

test("chapters appear once one is reached, and the second night opens once the first is won", () => {
  expect(names(["heads"])).toContain("chapters");
  expect(entries(["heads"]).find(e => e.item === "second")!.closed).toBe(true);
  expect(entries(["heads", "secondIntro"]).find(e => e.item === "second")!.closed).toBe(false);
});

test("moving past either end of the menu comes round to the other", () => {
  expect([stepTo(5, 0, 1), stepTo(5, 4, 1), stepTo(5, 0, -1)]).toEqual([1, 0, 4]);
});

test("the world follows the player: gate, then what they point at, then the night they chose", () => {
  const rest = { entered: true, looked: "menu", panel: null, asking: null, leaving: false } as const;
  expect(homeView({ ...rest, entered: false })).toBe("gate");
  expect(homeView(rest)).toBe("menu");
  expect(homeView({ ...rest, looked: "quick" })).toBe("quick");
  expect(homeView({ ...rest, panel: "settings" })).toBe("settings"); // the pointer has left the word, but the settings are open
  expect(homeView({ ...rest, looked: "quick", asking: "begin" })).toBe("begin");
  expect(homeView({ ...rest, asking: "begin", leaving: true })).toBe("leaving");
});

test("he laughs as his eyes light, and sooner if the player hurries him", () => {
  vi.useFakeTimers();
  const laughAfter = (press: number | null, stop = false) => {
    const page = new EventTarget(), from = Date.now(), times: number[] = [];
    const cancel = onEyes(() => times.push(Date.now() - from), page as Window);
    if (press !== null) {
      vi.advanceTimersByTime(press);
      page.dispatchEvent(new Event("pointerdown"));
    }
    if (stop) cancel();
    vi.advanceTimersByTime(10_000);
    page.dispatchEvent(new Event("keydown"));
    vi.advanceTimersByTime(10_000);
    return times;
  };
  expect(laughAfter(null)).toEqual([LAUGH_AT]);
  expect(laughAfter(200)).toEqual([LAUGH_AT]); // too soon to be a second tap
  expect(laughAfter(1000)).toEqual([1000 + (LAUGH_AT - 1000) / 4]);
  expect(laughAfter(1000, true)).toEqual([]);
  vi.useRealTimers();
});

test("the ember sound is short, soft and ends in silence", () => {
  const sound = ember(48000), loudest = Math.max(...sound.map(Math.abs));
  expect(sound.length).toBeLessThan(48000 * 0.15);
  expect(loudest).toBeLessThan(0.1);
  expect(loudest).toBeGreaterThan(0.005);
  expect(Math.abs(sound.at(-1)!)).toBeLessThan(0.001);
});

test("the laugh is found after the long pause that follows his words", () => {
  const rate = 16000, clip = new Float32Array(rate * 3);
  const fill = (from: number, to: number) => clip.fill(0.2, from * rate, to * rate);
  fill(0.3, 0.6); // his words, with a short gap between them
  fill(0.66, 1);
  fill(1.3, 1.8); // the laugh, which has gaps of its own
  fill(2.2, 2.4); // even longer ones
  expect(afterPause(clip, rate)).toBeCloseTo(1.3, 1);
  expect(afterPause(new Float32Array(rate).fill(0.2), rate)).toBe(0); // no pause, so all of it plays
});
