import { expect, test, vi } from "vitest";
import { CHAPTERS, progressStore } from "../lib/chapters";
import { isEnd, next, ruleFor, start } from "../lib/game";
import { keepsake, wrap } from "../lib/keepsake";

const box = (stored: string | null = null) => ({ getItem: vi.fn(() => stored), setItem: vi.fn() });

test("every chapter starts in its place and can be played to an end", () => {
  for (const { from, mode } of CHAPTERS) {
    let s = start(mode, from);
    expect(s).toMatchObject({ scene: from, torches: 3, mode });
    for (let i = 0; i < 20 && !isEnd(s.scene); i++) {
      const rule = ruleFor(s.scene);
      s = next(s, s.scene === "finalRiddle" ? { type: "silenceHeld" } : rule === "speak" ? { type: "answered", ok: true } : rule === "touch" ? { type: "touched", correct: true } : { type: "done" });
    }
    expect(["won", "freed"]).toContain(s.scene);
  }
});
test("a scene from another night can't be a start", () => {
  expect(start("quick", "finale").scene).toBe("quickIntro");
});
test("chapters open as they're reached, and winning opens the second night", () => {
  const store = box(), progress = progressStore(() => store), told = vi.fn();
  progress.subscribe(told);
  expect(progress.get()).toEqual([]);
  progress.reach("intro");
  progress.reach("quickHeads");
  expect(told).not.toHaveBeenCalled();
  progress.reach("heads");
  progress.reach("heads");
  progress.reach("won");
  expect(progress.get()).toEqual(["heads", "secondIntro"]);
  expect(told).toHaveBeenCalledTimes(2);
  expect(store.setItem).toHaveBeenLastCalledWith("maun-reached", '["heads","secondIntro"]');
});
test("damaged or missing storage opens nothing and breaks nothing", () => {
  for (const bad of ["{", "7", '"heads"', '["nowhere",3]']) expect(progressStore(() => box(bad)).get()).toEqual([]);
  const none = progressStore(() => { throw new Error("blocked"); });
  none.reach("heads");
  expect(none.get()).toEqual(["heads"]);
});

test("the ending card keeps the last three different beliefs", () => {
  expect(keepsake("won", ["a", "b", "b", " ", "c", "d"], "He said.")).toEqual({ title: "I stayed silent, and won", beliefs: ["b", "c", "d"], reply: "He said." });
  expect(keepsake("won", [], "He said.")).toBeNull();
  expect(keepsake("heads", ["a"], null)).toBeNull();
});
test("long words on the card wrap", () => {
  const width = (t: string) => t.length;
  expect(wrap("The mind makes  a person", 10, width)).toEqual(["The mind", "makes a", "person"]);
  expect(wrap("Thiruvananthapuram is far", 10, width)).toEqual(["Thiruvananthapuram", "is far"]);
  expect(wrap("", 10, width)).toEqual([]);
});
