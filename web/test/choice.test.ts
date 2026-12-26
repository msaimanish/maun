import { expect, test } from "vitest";
import { readChoice } from "../lib/choice";
import { dealGrief } from "../lib/grief";
import { dealRhyme, dealWhisper } from "../lib/whisper";

const whisper = () => { const { shown, target } = dealWhisper(); return { test: "whisper", shown, target, picked: shown[2] }; };
const rhyme = () => { const { shown, target } = dealRhyme(); return { test: "whisper", shown, target, picked: shown[2] }; };
const grief = () => {
  const cards = dealGrief();
  return { test: "grief", shown: cards.map(c => c.clip), target: cards.find(c => c.emotion === "sad")!.clip, picked: cards[0].clip };
};
test("every choice the game can make is accepted", () => {
  for (let i = 0; i < 200; i++) for (const c of [whisper(), rhyme(), grief()]) expect(readChoice(c)).toEqual(c);
});
test("made-up choices are refused", () => {
  const w = whisper(), g = grief();
  const bad = [
    null, "x", {}, { ...w, test: "other" }, { ...w, picked: "word_99" }, { ...w, target: "h1" },
    { ...w, shown: w.shown.slice(1) }, { ...w, shown: w.shown.map(() => "word_0") }, { ...w, shown: "word_0" },
    { ...w, shown: [...w.shown.slice(1), "rhyme_0"], target: "rhyme_0", picked: "rhyme_0" }, { ...w, test: "grief" }, { ...g, test: "whisper" }, { ...g, target: g.shown.find(id => !id.endsWith("sad")) },
    { ...g, shown: ["grief_0_sad", "grief_0_happy", "grief_0_angry"], target: "grief_0_sad", picked: "grief_0_sad" },
    { ...g, shown: ["grief_0_sad", "grief_1_sad", "grief_2_angry"], target: "grief_0_sad", picked: "grief_0_sad" },
  ];
  for (const b of bad) expect(readChoice(b), JSON.stringify(b)).toBeNull();
});
test("anything extra is dropped", () => {
  expect(readChoice({ ...whisper(), name: "Asha" })).not.toHaveProperty("name");
});
