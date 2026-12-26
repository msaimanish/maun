import { expect, test } from "vitest";
import { next, ruleFor, start, type State } from "../lib/game";
const at = (scene: State["scene"], torches = 3): State => ({ ...start(), scene, torches });

test("a quiet player with good answers reaches the end", () => {
  let s = start();
  const events = [{type:"done"},{type:"done"},{type:"answered",ok:true},{type:"touched",correct:true},{type:"done"},{type:"touched",correct:false},{type:"done"},{type:"answered",ok:true},{type:"done"},{type:"answered",ok:true},{type:"done"},{type:"silenceHeld"}] as const;
  for (const e of events) s = next(s, e);
  expect(s.scene).toBe("won");
  expect(s.torches).toBe(3);
});
test("Quick Play asks two riddles, attacks and stops", () => {
  let s = start("quick");
  const seen = [s.scene];
  for (const type of ["done", "answered", "answered", "done"] as const) {
    s = next(s, type === "answered" ? { type, ok: true } : { type });
    seen.push(s.scene);
  }
  expect(seen).toEqual(["quickIntro", "quickHeads", "quickSuitors", "attack", "quickEnd"]);
  expect(next(s, { type: "done" })).toBe(s);
});
test("speaking during a tale costs one torch and the tale goes on", () => {
  expect(next(at("heads"), {type:"spoke"})).toMatchObject({ scene: "heads", torches: 2 });
});
test("losing the last torch restarts that act with one torch", () => {
  expect(next(at("suitorsDeeds", 1), {type:"spoke"})).toMatchObject({ scene: "suitors", torches: 1, restarted: true });
});
test("a weak answer costs a torch but never the last one", () => {
  expect(next(at("headsRiddle", 2), {type:"answered",ok:false})).toMatchObject({ scene: "whisper", torches: 1 });
  expect(next(at("headsRiddle", 1), {type:"answered",ok:false})).toMatchObject({ scene: "whisper", torches: 1 });
});
test("a correct whisper relights a torch, up to three", () => {
  expect(next(at("whisper", 2), {type:"touched",correct:true}).torches).toBe(3);
  expect(next(at("whisper", 3), {type:"touched",correct:true}).torches).toBe(3);
});
test("the grief choice never changes torches", () => {
  expect(next(at("grief", 2), {type:"touched",correct:false})).toMatchObject({ scene: "suitorsDeeds", torches: 2 });
});
test("the last riddle: silence wins, speaking twice loses", () => {
  const once = next(at("finalRiddle"), {type:"spoke"});
  expect(once).toMatchObject({ scene: "finalRiddle", finalTries: 1 });
  expect(next(once, {type:"spoke"}).scene).toBe("lost");
  expect(next(once, {type:"silenceHeld"}).scene).toBe("won");
});
test("speaking when the rule is speak is not punished", () => {
  expect(ruleFor("headsRiddle")).toBe("speak");
  expect(next(at("headsRiddle"), {type:"spoke"})).toEqual(at("headsRiddle"));
});
test("each act restarts in the right place", () => {
  const restart = (scene: State["scene"]) => next(at(scene, 1), {type:"spoke"}).scene;
  expect(restart("grief")).toBe("suitors");
  for (const scene of ["heads", "whisper", "suitors", "attack", "finale"] as const) expect(restart(scene)).toBe(scene);
});
test("events that do not fit the scene change nothing", () => {
  const cases = [["heads", {type:"answered",ok:true}], ["heads", {type:"silenceHeld"}], ["headsRiddle", {type:"done"}], ["whisper", {type:"done"}],
    ["finalRiddle", {type:"done"}], ["intro", {type:"spoke"}], ["won", {type:"done"}], ["lost", {type:"spoke"}]] as const;
  for (const [scene, event] of cases) {
    const before = at(scene);
    expect(next(before, event), scene).toBe(before);
  }
});

test("the second night: a tale, a harder word, his attack and a warning", () => {
  let s = start("second");
  const seen = [s.scene];
  for (const e of [{type:"done"},{type:"done"},{type:"answered",ok:true},{type:"touched",correct:true},{type:"done"},{type:"answered",ok:true},{type:"done"}] as const) {
    s = next(s, e);
    seen.push(s.scene);
  }
  expect(seen).toEqual(["secondIntro", "promise", "promiseRiddle", "rhyme", "attack", "defence", "warning", "freed"]);
  expect(s.torches).toBe(3);
  expect(next(s, { type: "spoke" })).toBe(s);
});
test("the second night keeps the same torch rules", () => {
  const night = (scene: State["scene"], torches: number): State => ({ ...start("second"), scene, torches });
  expect(next(night("promise", 3), {type:"spoke"})).toMatchObject({ scene: "promise", torches: 2 });
  expect(next(night("warning", 1), {type:"spoke"})).toMatchObject({ scene: "warning", torches: 1, restarted: true });
  expect(next(night("rhyme", 2), {type:"touched",correct:true})).toMatchObject({ scene: "attack", torches: 3 });
  expect(next(night("rhyme", 2), {type:"touched",correct:false})).toMatchObject({ scene: "attack", torches: 2 });
});
