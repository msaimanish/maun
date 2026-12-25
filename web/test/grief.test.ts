import { expect, test } from "vitest";
import { dealGrief } from "../lib/grief";
import { dealWhisper } from "../lib/whisper";
import { lineById } from "../lib/story";

test("each game uses three voices and three feelings, once each", () => {
  const d = dealGrief();
  expect(new Set(d.map(c => c.voice)).size).toBe(3);
  expect(new Set(d.map(c => c.emotion)).size).toBe(3);
  expect(d[0].clip).toBe(`grief_${d[0].voice}_${d[0].emotion}`);
});
test("voices and feelings are not tied together or to a position", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 3000; i++) dealGrief().forEach((c, pos) => seen.add(`${pos}${c.clip}`));
  expect(seen.size).toBe(27);
});
test("the whispered word can be any of the six, in any place", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 3000; i++) {
    const { shown, target } = dealWhisper();
    expect(new Set(shown).size).toBe(6);
    seen.add(`${shown.indexOf(target)}${target}`);
  }
  expect(seen.size).toBe(36);
  for (const s of seen) expect(lineById(s.slice(1)).kind).toBe("test");
});
