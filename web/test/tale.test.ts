import { expect, test } from "vitest";
import { Tale, type Player } from "../lib/tale";

/** A voice that finishes a line only when the test says so. */
function fakeVoice() {
  const played: string[] = [];
  let end = () => {};
  const voice: Player = {
    prepare() {}, walk() {}, pause() {}, resume() {}, playData: async () => {},
    play(id) { played.push(id); return new Promise<void>(r => { end = r; }); },
    stop() { end(); },
  };
  const settle = () => new Promise(r => setTimeout(r));
  return { voice, played, finish: async (lines = 1) => { for (let i = 0; i < lines; i++) { end(); await settle(); } }, settle };
}
async function begin() {
  const f = fakeVoice();
  const tale = new Tale(f.voice, () => {});
  void tale.run();
  await f.settle();
  return { ...f, tale };
}
const INTRO = 5, HEADS = 9;

test("scenes play in order and wait at a riddle", async () => {
  const { tale, played, finish } = await begin();
  await finish(INTRO);
  expect(tale.view.state.scene).toBe("heads");
  await finish(HEADS + 1);
  expect(played).toEqual(["i1", "i2", "i3", "i4", "i5", "h1", "h2", "h3", "h4", "h5", "h6", "h7", "h8", "h9", "h10"]);
  expect(tale.view).toMatchObject({ state: { scene: "headsRiddle", torches: 3 }, waiting: true });
});
test("speaking stops him, he laughs, and the same line plays again", async () => {
  const { tale, played, finish, settle } = await begin();
  await finish(INTRO + 1);
  tale.send({ type: "spoke" });
  await settle();
  expect(played.slice(-2)).toEqual(["h2", "r1"]);
  expect(tale.view.state.torches).toBe(2);
  await finish();
  expect(played.at(-1)).toBe("h2");
});
test("he can't be spoken over twice while he is laughing", async () => {
  const { tale, finish, settle } = await begin();
  await finish(INTRO);
  tale.send({ type: "spoke" });
  await settle();
  tale.send({ type: "spoke" });
  expect(tale.view.state.torches).toBe(2);
});
test("losing the last torch starts the act again", async () => {
  const { tale, played, finish, settle } = await begin();
  await finish(INTRO + 3);
  for (let i = 0; i < 3; i++) { tale.send({ type: "spoke" }); await settle(); if (i < 2) await finish(); }
  expect(played.at(-1)).toBe("o1");
  await finish();
  expect(played.at(-1)).toBe("h1");
  expect(tale.view.state).toMatchObject({ scene: "heads", torches: 1 });
});
test("an answer is met with a reply, then the next scene", async () => {
  const { tale, played, finish, settle } = await begin();
  await finish(INTRO + HEADS + 1);
  tale.send({ type: "answered", ok: true });
  await settle();
  expect(played.at(-1)).toBe("a1");
  await finish();
  expect(played.at(-1)).toBe("k1");
  expect(tale.view.waiting).toBe(false);
});
test("closing the tale stops everything", async () => {
  const { tale, played, settle } = await begin();
  tale.close();
  await settle();
  expect(played).toEqual(["i1"]);
});

test("only speech that begins while he tells a tale can count", async () => {
  const { tale, finish, settle } = await begin();
  expect(tale.listening()).toBeNull(); // the intro has no rule yet
  await finish(INTRO);
  const during = tale.listening();
  expect(during).not.toBeNull();
  tale.heard(during);
  await settle();
  expect(tale.view.state.torches).toBe(2);
  expect(tale.listening()).toBeNull(); // he's laughing
});
test("a late reply about an earlier moment is ignored", async () => {
  const { tale, finish, settle } = await begin();
  await finish(INTRO);
  const first = tale.listening(), second = tale.listening();
  tale.heard(first);
  await settle();
  await finish(); // he stops laughing
  tale.heard(second); // began before the laugh
  tale.heard(null);
  expect(tale.view.state.torches).toBe(2);
  const last = tale.listening();
  await finish(HEADS);
  expect(tale.view.state.scene).toBe("headsRiddle");
  tale.heard(last);
  expect(tale.view.state).toMatchObject({ scene: "headsRiddle", torches: 2 });
  expect(tale.listening()).toBeNull(); // now he may speak
});
test("nothing said while the game is paused counts as an answer", async () => {
  const { tale, finish } = await begin();
  await finish(INTRO + HEADS + 1);
  expect(tale.answering()).not.toBeNull();
  tale.pause();
  expect(tale.answering()).toBeNull();
  tale.resume();
  expect(tale.answering()).not.toBeNull();
});
test("his taunts in the last riddle are loaded before they are due", async () => {
  const f = fakeVoice(), ready: string[] = [];
  const tale = new Tale({ ...f.voice, prepare: id => ready.push(id) }, () => {}, "full", "finale");
  void tale.run();
  await f.settle();
  while (f.played.at(-1) !== "f7") await f.finish();
  await f.finish();
  expect(ready).toEqual(expect.arrayContaining(["f8", "f9"]));
  tale.close();
});
