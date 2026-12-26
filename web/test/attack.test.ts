import { beforeEach, expect, test, vi } from "vitest";
import { attackKind, cleanAttack, firstReady, writeAttack } from "../lib/attack";
import type { Sarvam } from "../lib/sarvam";
const ok = { emotion: "angry", hi: "पहले तुमने कहा शरीर कुछ नहीं। अब राख से प्रेम?", en: "First the body was nothing. Now you love ashes?" };
test("a good attack gets its tag", () => {
  expect(cleanAttack(ok)).toEqual({ text: `<angry>${ok.hi}`, plain: ok.hi, en: ok.en, language: "hi" });
});
test("bad attacks are refused", () => {
  expect(cleanAttack({ ...ok, emotion: "lust" })).toBeNull();
  expect(cleanAttack({ ...ok, hi: "pehle tumne kaha" })).toBeNull();
  expect(cleanAttack({ ...ok, hi: "[LAUGH] " + ok.hi })).toBeNull();
  expect(cleanAttack({ ...ok, hi: "राजा ".repeat(60) })).toBeNull();
  expect(cleanAttack({ ...ok, en: "" })).toBeNull();
});
test("he only claims a contradiction when the score is high", () => {
  expect(attackKind(0.4)).toBe("contradiction");
  expect(attackKind(0.39)).toBe("challenge");
});
test("the performed clip wins if it is ready in time", async () => {
  const fast = vi.fn(async () => "fast");
  expect(await firstReady(Promise.resolve("slow"), fast, 50)).toEqual({ clip: "slow", voice: "performed" });
  expect(fast).not.toHaveBeenCalled();
});
test("the fast voice steps in when the performed one is late or fails", async () => {
  const never = new Promise<string>(() => {});
  expect((await firstReady(never, async () => "fast", 10)).voice).toBe("fast");
  expect((await firstReady(Promise.reject(new Error("422")), async () => "fast", 1000)).voice).toBe("fast");
});

test("the King is never spoken to as a woman", () => {
  expect(cleanAttack({ ...ok, hi: "अब तुम क्या कर रही हो, राजा?", en: "What are you doing now, King?" })).toBeNull();
});
test("subtitles must keep the question, and not invent one", () => {
  expect(cleanAttack({ ...ok, en: "First the body was nothing. Now you love ashes." })).toBeNull();
  expect(cleanAttack({ ...ok, hi: ok.hi.replace("?", "।") })).toBeNull();
});
test("a Hindi question that ends like a statement gets its question mark back", () => {
  const line = cleanAttack({ ...ok, hi: "तुम कहते हो कि काम ही प्यार है। तो क्या शब्द कुछ नहीं।", en: "You say actions are love. So are words nothing?" });
  expect(line?.plain).toBe("तुम कहते हो कि काम ही प्यार है। तो क्या शब्द कुछ नहीं?");
});
test("he never names anyone, because the two tales have different people in them", () => {
  expect(cleanAttack({ ...ok, hi: "पहले मीरा को चुनना था। अब जादू वाले ने उसे कमा लिया?" })).toBeNull();
  expect(cleanAttack({ ...ok, en: "First Maya should choose. Now he has earned her?" })).toBeNull();
});
test("he can't turn \"the one who\" into a woman the player never mentioned", () => {
  const lines = [{ ...ok, en: "First the body was nothing. Now the woman who weeps wins?" }, { ...ok, hi: "पहले शरीर कुछ नहीं। अब रोने वाली औरत जीतेगी?" }];
  for (const line of lines) {
    expect(cleanAttack(line, ["The body is nothing.", "The one who weeps wins."])).toBeNull();
    expect(cleanAttack(line, ["The body is nothing.", "A woman should choose."])).not.toBeNull();
  }
});

const askJson = vi.fn(), yesEach = vi.fn();
const sarvam = { askJson, yesEach } as unknown as Sarvam;
const beliefs = { earlier: "The body is nothing.", now: "Loving her ashes is what matters." };
const lines = [0, 1, 2, 3].map(i => ({ ...ok, en: `Line ${i}?` }));
/** Every check passes, except the ones given. */
const scores = (low: Record<string, number> = {}) => async (_: unknown, questions: Record<string, string>) =>
  Object.fromEntries(Object.keys(questions).map(k => [k, low[k] ?? 0.9]));
beforeEach(() => {
  vi.resetAllMocks();
  askJson.mockResolvedValue({ clash: "x", lines });
  yesEach.mockImplementation(scores());
});

test("the line with the best weakest check wins", async () => {
  yesEach.mockImplementation(scores({ true_1: 0.6, hindi_2: 0.2, same_4: 0.8 }));
  expect((await writeAttack(sarvam, "contradiction", beliefs))?.en).toBe("Line 2?");
});
test("a line that can't be performed never wins, however well it scores", async () => {
  askJson.mockResolvedValue({ clash: "x", lines: [{ ...ok, hi: "[LAUGH] राजा?" }, lines[1]] });
  yesEach.mockImplementation(scores({ true_2: 0.7 }));
  expect((await writeAttack(sarvam, "contradiction", beliefs))?.en).toBe("Line 1?");
});
test("if no line is good enough he writes again, three times at most", async () => {
  yesEach.mockImplementationOnce(scores({ true_1: 0.1, true_2: 0.1, true_3: 0.1, true_4: 0.49 }));
  expect(await writeAttack(sarvam, "contradiction", beliefs)).not.toBeNull();
  expect(askJson).toHaveBeenCalledTimes(2);
  askJson.mockClear();
  yesEach.mockImplementation(async (_: unknown, q: Record<string, string>) => Object.fromEntries(Object.keys(q).map(k => [k, 0.1])));
  expect(await writeAttack(sarvam, "contradiction", beliefs)).toBeNull();
  expect(askJson).toHaveBeenCalledTimes(3);
});
test("he doesn't write again when time is short", async () => {
  yesEach.mockResolvedValue({});
  expect(await writeAttack(sarvam, "contradiction", beliefs, () => false)).toBeNull();
  expect(askJson).toHaveBeenCalledTimes(1);
});
test("a challenge never tells the writer the beliefs clash, and is checked for accusations", async () => {
  yesEach.mockImplementation(scores({ accuses_1: 0 }));
  await writeAttack(sarvam, "challenge", beliefs);
  expect(askJson.mock.calls[0][0]).toContain("Do not say or suggest that he contradicted himself.");
  expect(askJson.mock.calls[0][0]).not.toContain("do not fit together");
  expect(Object.values(yesEach.mock.calls[0][1]).join(" ")).toContain("contradict");
  await writeAttack(sarvam, "contradiction", beliefs);
  expect(askJson.mock.calls[1][0]).toContain("do not fit together");
});
test("a challenge needs a higher score, because Prism is less sure what the King said", async () => {
  const low = Object.fromEntries([1, 2, 3, 4].flatMap(n => [[`true_${n}`, 0.55], [`accuses_${n}`, 0]]));
  yesEach.mockImplementation(scores(low));
  expect(await writeAttack(sarvam, "challenge", beliefs)).toBeNull();
  expect(await writeAttack(sarvam, "contradiction", beliefs)).not.toBeNull();
});
test("he writes from the player's own words, and the checks see the beliefs too", async () => {
  const said = { ...beliefs, saidEarlier: "The head, the body is a garment.", saidNow: "The one who stayed by her ashes." };
  await writeAttack(sarvam, "contradiction", said);
  expect(JSON.parse(askJson.mock.calls[0][1])).toEqual({ earlier: said.saidEarlier, now: said.saidNow });
  expect(yesEach.mock.calls[0][0]).toMatchObject({ earlier: "The body is nothing. (He said: The head, the body is a garment.)" });
});
test("names are taken out of the player's words before he writes", async () => {
  await writeAttack(sarvam, "contradiction", { ...beliefs, saidEarlier: "Neither. Meera should choose for herself.", saidNow: "The one with Suraj's head, not chandan." });
  expect(JSON.parse(askJson.mock.calls[0][1])).toEqual({ earlier: "Neither. the woman should choose for herself.", now: "The one with the wise friend's head, not the strong friend." });
});
test("a challenge uses the beliefs alone, because extra words made him mix up the two answers", async () => {
  yesEach.mockImplementation(scores({ accuses_1: 0 }));
  await writeAttack(sarvam, "challenge", { ...beliefs, saidEarlier: "The head.", saidNow: "The ashes." });
  expect(JSON.parse(askJson.mock.calls[0][1])).toEqual(beliefs);
  expect(yesEach.mock.calls[0][0]).toMatchObject(beliefs);
});
test("a woman he did mention may appear in the attack", async () => {
  askJson.mockResolvedValue({ thought: "x", lines: [{ ...ok, en: "First the body was nothing. Now her ashes matter?" }] });
  const plain = { earlier: "The body is nothing.", now: "Remains matter." };
  expect(await writeAttack(sarvam, "contradiction", plain)).toBeNull();
  expect(await writeAttack(sarvam, "contradiction", { ...plain, saidNow: "He stayed by her ashes." })).not.toBeNull();
});
test("a challenge that sounds like an accusation loses", async () => {
  yesEach.mockImplementation(scores({ accuses_1: 0.9, accuses_2: 0.05, accuses_3: 0.7, accuses_4: 0.6 }));
  expect((await writeAttack(sarvam, "challenge", beliefs))?.en).toBe("Line 1?");
});
