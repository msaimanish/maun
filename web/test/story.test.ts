import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
const story = JSON.parse(readFileSync(new URL("../story/story.json", import.meta.url), "utf8")) as { id: string; text: string; en: string; role: string }[];
const voices = JSON.parse(readFileSync(new URL("../story/voices.json", import.meta.url), "utf8"));
test("every line can be performed", () => {
  expect(new Set(story.map(l => l.id)).size).toBe(story.length);
  for (const l of story) {
    const emotions = l.text.match(/<[^>]*>/g) ?? [], sounds = l.text.match(/\[[^\]]*\]/g) ?? [];
    expect(emotions.length, l.id).toBeLessThanOrEqual(1);
    for (const e of emotions) expect(["<happy>","<sad>","<angry>","<fear>","<confused>","<whisper>","<shout>"], l.id).toContain(e);
    for (const s of sounds) expect(["[LAUGH]","[CRY]","[SIGH]","[COUGH]"], l.id).toContain(s);
    expect(l.text.length, l.id).toBeLessThanOrEqual(500);
    expect(l.text.replace(/<[^>]*>|\[[^\]]*\]/g, ""), l.id).not.toMatch(/[A-Za-z]/);
    expect(l.en.length, l.id).toBeGreaterThan(0);
    expect(voices[l.role], l.id).toBeTruthy();
  }
});
