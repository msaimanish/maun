import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Mode } from "../lib/game";
import { Tale, wordsOf, type Attack, type Player } from "../lib/tale";
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** Every line lasts a second, unless it's stopped. */
async function begin(mode: Mode = "full", sounds: (id: string) => boolean = () => true) {
  const played: { id: string; pos?: string }[] = [];
  let end = () => {}, paused = false, goOn = () => {};
  const walks: boolean[] = [];
  const play = (id: string, pos?: string) => {
    played.push({ id, pos });
    const heard = sounds(id);
    return new Promise<boolean>(done => { const r = () => done(heard); end = r; setTimeout(() => (paused ? (goOn = r) : r()), 1000); });
  };
  const voice: Player = {
    prepare() {},
    walk(on) { walks.push(on); },
    play,
    playData: async (audio, pos) => void (await play(audio, pos)),
    stop() { end(); },
    pause() { paused = true; },
    resume() { paused = false; goOn(); },
  };
  const tale = new Tale(voice, () => {}, mode);
  void tale.run();
  const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);
  const until = async (scene: string, waiting = true) => {
    for (let i = 0; i < 400 && !(tale.view.state.scene === scene && tale.view.waiting === waiting && !tale.view.reacting); i++) await wait(0.25);
    expect(tale.view.state.scene).toBe(scene);
  };
  const ids = () => played.map(p => p.id);
  return { tale, played, ids, wait, until, walking: () => walks.at(-1) };
}
type Game = Awaited<ReturnType<typeof begin>>;
const answer = ({ tale }: Game, ok = true) => tale.answered(tale.answering(), ok);
async function toGrief(g: Game) {
  await g.until("headsRiddle"); answer(g);
  await g.until("whisper"); g.tale.touch(g.tale.view.cards!.target);
  await g.until("grief");
}
async function toFinalRiddle(g: Game) {
  await toGrief(g); g.tale.touch(g.tale.view.cards!.target);
  await g.until("suitorsRiddle"); answer(g);
  await g.until("defence"); answer(g);
  await g.until("finalRiddle");
}

test("the whole story can be won, and ends with what the player heard", async () => {
  const g = await begin();
  await toFinalRiddle(g);
  await g.wait(12);
  expect(g.tale.view.state.scene).toBe("won");
  await g.wait(4);
  expect(g.ids().slice(-3)).toEqual(["v1", "v2", "v3"]);
  expect(g.tale.view).toMatchObject({ over: true, state: { torches: 3 } });
  expect(g.tale.view.choices.map(c => [c.test, c.picked === c.target])).toEqual([["whisper", true], ["grief", true]]);
});
test("he whispers one word between his two lines, and it can be heard once more", async () => {
  const g = await begin();
  await g.until("headsRiddle"); answer(g);
  await g.until("whisper");
  const { target, shown } = g.tale.view.cards!;
  expect(g.ids().slice(-5)).toEqual(["k1", "k2", "w1", target, "w2"]);
  expect(shown).toHaveLength(6);
  g.tale.repeat();
  await g.wait(1);
  g.tale.repeat();
  await g.wait(1);
  expect(g.ids().filter(id => id === target)).toHaveLength(2);
  expect(g.tale.view).toMatchObject({ waiting: true, line: "w2", cards: { repeated: true } });
});
test("a wrong word is recorded and answered", async () => {
  const g = await begin();
  await g.until("headsRiddle"); answer(g);
  await g.until("whisper");
  const { target, shown } = g.tale.view.cards!;
  const picked = shown.find(id => id !== target)!;
  g.tale.touch("word_99"); // not on the screen
  g.tale.touch(picked);
  await g.wait(0.1);
  expect(g.ids().at(-1)).toBe("t2");
  expect(g.tale.view.choices).toEqual([{ test: "whisper", shown, target, picked }]);
});
test("speaking instead of touching costs a torch, then he waits for the touch again", async () => {
  const g = await begin();
  await g.until("headsRiddle"); answer(g);
  await g.until("whisper");
  const { target } = g.tale.view.cards!;
  const before = g.ids().length;
  g.tale.heard(g.tale.listening());
  await g.wait(1.5);
  expect(g.ids().slice(before)).toEqual(["r1"]);
  expect(g.tale.view).toMatchObject({ waiting: true, state: { scene: "whisper", torches: 2 }, cards: { target } });
});
test("the three griefs come from the left, the front and the right", async () => {
  const g = await begin();
  await toGrief(g);
  const { shown, target } = g.tale.view.cards!;
  expect(g.played.slice(-3)).toEqual(shown.map((id, i) => ({ id, pos: ["left", "front", "right"][i] })));
  expect(target).toMatch(/^grief_\d_sad$/);
});
test("only the first grief choice is kept if the act starts again", async () => {
  const g = await begin();
  await toGrief(g);
  const first = g.tale.view.cards!;
  g.tale.touch(first.shown[0]);
  await g.until("suitorsDeeds", false);
  for (let i = 0; i < 3; i++) { g.tale.heard(g.tale.listening()); await g.wait(1.5); }
  await g.until("grief");
  g.tale.touch(g.tale.view.cards!.shown[1]);
  expect(g.tale.view.choices.filter(c => c.test === "grief")).toEqual([{ test: "grief", shown: first.shown, target: first.target, picked: first.shown[0] }]);
});
test("a choice between clips that never played isn't counted", async () => {
  const g = await begin("full", id => !id.startsWith("word_") && id !== "grief_1_happy" && id !== "grief_1_sad" && id !== "grief_1_angry");
  await g.until("headsRiddle"); answer(g);
  await g.until("whisper"); g.tale.touch(g.tale.view.cards!.target);
  await g.until("grief"); g.tale.touch(g.tale.view.cards!.target);
  await g.until("suitorsRiddle"); // the tale goes on all the same
  expect(g.tale.view.choices).toEqual([]);
});
test("a word that plays only when it is asked for again does count", async () => {
  let tries = 0;
  const g = await begin("full", id => !id.startsWith("word_") || ++tries > 1);
  await g.until("headsRiddle"); answer(g);
  await g.until("whisper");
  g.tale.repeat();
  await g.wait(1.5);
  g.tale.touch(g.tale.view.cards!.target);
  expect(g.tale.view.choices).toHaveLength(1);
});
test("cards can't be touched before he has finished", async () => {
  const g = await begin();
  await g.until("headsRiddle"); answer(g);
  await g.until("whisper", false);
  g.tale.touch(g.tale.view.cards!.target);
  expect(g.tale.view.choices).toEqual([]);
});
test("in the last riddle he taunts at 4 and 8 seconds, and 12 seconds of silence wins", async () => {
  const g = await begin();
  await toFinalRiddle(g);
  expect(g.ids().at(-1)).toBe("f7");
  await g.wait(3.5);
  expect(g.ids().at(-1)).toBe("f7");
  await g.wait(1);
  expect(g.ids().at(-1)).toBe("f8");
  await g.wait(4);
  expect(g.ids().at(-1)).toBe("f9");
  expect(g.tale.view.state.scene).toBe("finalRiddle");
  await g.wait(3.5);
  expect(g.tale.view.state.scene).toBe("won");
});
test("speaking in the last riddle starts it again once, then loses", async () => {
  const g = await begin();
  await toFinalRiddle(g);
  await g.wait(9);
  g.tale.heard(g.tale.listening());
  await g.wait(1.5);
  expect(g.ids().slice(-2)).toEqual(["x1", "f7"]);
  await g.wait(1); // f7 ends, and the 12 seconds begin again
  await g.wait(10);
  expect(g.tale.view.state.scene).toBe("finalRiddle");
  g.tale.heard(g.tale.listening());
  await g.wait(2);
  expect(g.ids().at(-1)).toBe("x2");
  expect(g.tale.view).toMatchObject({ over: true, state: { scene: "lost" } });
});
test("he uses a saved attack, and an answer counts only while it's wanted", async () => {
  const g = await begin();
  await g.until("headsRiddle");
  const early = g.tale.answering();
  expect(early).not.toBeNull();
  g.tale.answered(early, true);
  expect(g.tale.answering()).toBeNull(); // he's replying
  await g.until("whisper");
  g.tale.answered(early, true); // too late
  expect(g.tale.view.state.scene).toBe("whisper");
  g.tale.touch(g.tale.view.cards!.target);
  await g.until("grief"); g.tale.touch(g.tale.view.cards!.target);
  await g.until("suitorsRiddle"); answer(g, false);
  await g.until("defence");
  expect(g.ids().slice(-5, -1)).toEqual(["q1", "k3", "k4", "p1"]);
  expect(g.ids().at(-1)).toMatch(/^b[12]$/);
});

const ATTACK: Attack = { said: "पहले शरीर कुछ नहीं। अब राख?", en: "First the body was nothing. Now ashes?", audio: "his-attack", voice: "performed", kind: "contradiction" };
/** Up to the second riddle, answered with an attack on its way. */
async function toAttack(attack: Attack | null, seconds: number) {
  const g = await begin();
  await toGrief(g); g.tale.touch(g.tale.view.cards!.target);
  await g.until("suitorsRiddle");
  g.tale.expect(new Promise(r => setTimeout(() => r(attack), seconds * 1000)));
  answer(g);
  return g;
}

test("he walks in silence until his attack is ready, then uses the player's own words", async () => {
  const g = await toAttack(ATTACK, 10);
  await g.wait(9); // a1, k3 and k4 are over
  expect(g.ids().at(-1)).toBe("k4");
  expect(g.tale.view.musing).toBe(true);
  expect(g.walking()).toBe(true);
  await g.wait(1.5);
  expect(g.ids().at(-1)).toBe("p1");
  expect(g.tale.view.musing).toBe(false);
  expect(g.walking()).toBe(false);
  await g.until("defence");
  expect(g.played.at(-1)).toEqual({ id: "his-attack", pos: "behindLeft" });
  expect(wordsOf(g.tale.view, "hi")).toEqual({ said: ATTACK.said, en: ATTACK.en }); // still on screen while they answer
  answer(g);
  await g.wait(0.5);
  expect(wordsOf(g.tale.view, "hi")?.en).toContain("I give in");
});
test("if nothing comes, he uses a saved line", async () => {
  const g = await toAttack(null, 10);
  await g.until("defence");
  expect(g.ids().at(-1)).toMatch(/^b[12]$/);
  expect(wordsOf(g.tale.view, "hi")?.en).toMatch(/Prove it|one more reason/);
});
test("speaking while he thinks costs a torch, and his attack still comes", async () => {
  const g = await toAttack(ATTACK, 10);
  await g.wait(6);
  g.tale.heard(g.tale.listening());
  await g.wait(0.5);
  expect(g.ids().at(-1)).toMatch(/^r[123]$/);
  expect(g.tale.view).toMatchObject({ musing: false, state: { torches: 2 } });
  await g.until("defence");
  expect(g.ids().slice(-2)).toEqual(["p1", "his-attack"]);
});
test("losing the last torch plays the attack again without asking for a new one", async () => {
  const g = await toAttack(ATTACK, 5);
  await g.wait(6.5);
  for (let i = 0; i < 3; i++) { g.tale.heard(g.tale.listening()); await g.wait(1.2); }
  expect(g.tale.view.state).toMatchObject({ scene: "attack", torches: 1 });
  await g.until("defence");
  expect(g.ids().slice(-4)).toEqual(["k3", "k4", "p1", "his-attack"]);
});
test("a defence that begins just before his attack ends is still an answer", async () => {
  const g = await toAttack(ATTACK, 5);
  while (g.ids().at(-1) !== "his-attack") await g.wait(0.25);
  const mark = g.tale.listening();
  expect(mark).not.toBeNull();
  expect(g.tale.carriedOver(mark)).toBeNull(); // he hasn't finished
  await g.until("defence");
  const answered = g.tale.carriedOver(mark);
  expect(answered).toBe(g.tale.answering());
  g.tale.answered(answered, true);
  await g.wait(0.1);
  expect(g.ids().at(-1)).toBe("d1");
  expect(g.tale.view.state.torches).toBe(3);
});
test("talking over the end of a tale is not an answer to the riddle after it", async () => {
  const g = await begin();
  while (g.ids().at(-1) !== "h9") await g.wait(0.25);
  const mark = g.tale.listening();
  await g.until("headsRiddle");
  expect(g.tale.carriedOver(mark)).toBeNull();
});
test("closing the page while he thinks stops everything", async () => {
  const g = await toAttack(ATTACK, 10);
  await g.wait(6);
  g.tale.close();
  await g.wait(10);
  expect(g.ids().at(-1)).toBe("k4");
});

test("Quick Play: two riddles, then his attack, and it's over", async () => {
  const g = await begin("quick");
  await g.until("quickHeads");
  expect(g.ids()).toEqual(["i1", "i4", "z1"]);
  answer(g);
  await g.until("quickSuitors");
  g.tale.expect(Promise.resolve(ATTACK));
  answer(g);
  await g.wait(8);
  expect(g.ids()).toEqual(["i1", "i4", "z1", "a1", "z2", "a1", "k3", "k4", "p1", "his-attack"]);
  expect(g.tale.view).toMatchObject({ over: true, state: { scene: "quickEnd" } });
  expect(wordsOf(g.tale.view, "hi")?.en).toBe(ATTACK.en);
});

test("leaving the page pauses him, and he goes on with the same line", async () => {
  const g = await begin();
  await g.wait(5.5); // in the middle of h1
  g.tale.pause();
  await g.wait(60);
  expect(g.ids().at(-1)).toBe("h1");
  expect(g.tale.listening()).toBeNull(); // a phone call is not the King speaking
  g.tale.resume();
  await g.wait(0.5);
  expect(g.ids().at(-1)).toBe("h2");
  expect(g.tale.listening()).not.toBeNull();
});
test("the last riddle can't be won by leaving the page", async () => {
  const g = await begin();
  await toFinalRiddle(g);
  await g.wait(6);
  g.tale.pause();
  await g.wait(60);
  expect(g.tale.view.state.scene).toBe("finalRiddle");
  g.tale.resume();
  await g.wait(2);
  expect(g.ids().at(-1)).toBe("f7"); // he asks again
  await g.wait(9);
  expect(g.tale.view.state.scene).toBe("finalRiddle");
  await g.wait(6);
  expect(g.tale.view.state.scene).toBe("won");
});
test("an attack that arrives while the page is hidden waits for the player", async () => {
  const g = await toAttack(ATTACK, 10);
  await g.wait(6);
  g.tale.pause();
  await g.wait(30);
  expect(g.ids().at(-1)).toBe("p1");
  g.tale.resume();
  await g.until("defence");
  expect(g.ids().at(-1)).toBe("his-attack");
});
test("an answer judged while the page is hidden still counts", async () => {
  const g = await begin();
  await g.until("headsRiddle");
  const mark = g.tale.answering();
  g.tale.pause();
  g.tale.answered(mark, true);
  g.tale.resume();
  await g.until("whisper");
});

test("the second night can be played to its end, and he still attacks", async () => {
  const g = await begin("second");
  await g.until("promiseRiddle");
  expect(g.ids()).toEqual(["n1", "n2", "n3", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "c11"]);
  g.tale.expect(Promise.resolve(ATTACK));
  answer(g);
  await g.until("rhyme");
  const { target, shown, test: kind } = g.tale.view.cards!;
  expect(g.ids().slice(-5)).toEqual(["k1", "k2", "m1", target, "w2"]);
  expect(kind).toBe("whisper");
  expect([...shown].sort()).toEqual([0, 1, 2, 3, 4, 5].map(i => `rhyme_${i}`));
  g.tale.touch(target);
  await g.until("defence");
  expect(g.ids().slice(-5)).toEqual(["t1", "k3", "k4", "p1", "his-attack"]);
  answer(g);
  await g.wait(9);
  expect(g.ids().slice(-7)).toEqual(["d1", "y1", "y2", "y3", "y4", "y5", "y6"]);
  expect(g.tale.view).toMatchObject({ over: true, state: { scene: "freed" }, choices: [{ test: "whisper", picked: target }] });
});
test("a rhyming word can be heard once more", async () => {
  const g = await begin("second");
  await g.until("promiseRiddle"); answer(g);
  await g.until("rhyme");
  const { target } = g.tale.view.cards!;
  g.tale.repeat();
  await g.wait(1);
  expect(g.ids().filter(id => id === target)).toHaveLength(2);
});
