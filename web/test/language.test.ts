import { existsSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { POST as attack } from "../app/api/attack/route";
import { POST as listen } from "../app/api/listen/route";
import { cleanAttack, writeAttack } from "../lib/attack";
import { readChoice } from "../lib/choice";
import type { Sarvam } from "../lib/sarvam";
import { parse } from "../lib/settings";
import { clipFor, ENGLISH_READY, EVERY_LANGUAGE, LANGUAGES, named, saidIn, splitLanguage, story, wordOf } from "../lib/story";
import { report } from "../lib/stats";
import { toWav } from "../lib/wav";
import { dealWhisper } from "../lib/whisper";

const askJson = vi.fn(), yes = vi.fn(async () => 0.8), speak = vi.fn(async () => "QQ=="), transcribe = vi.fn(async () => "who is there");
const yesEach = vi.fn(async (_: unknown, q: object) => Object.fromEntries(Object.keys(q).map(k => [k, 0.9])));
vi.mock("../lib/server", () => ({ getSarvam: () => ({ askJson, yes, yesEach, speak, transcribe }), getDb: () => ({ countCall: async () => true }) }));

test("every line can be performed in English too, and says what the subtitle says", () => {
  for (const line of story) {
    const said = saidIn(line.id, "en");
    expect(said, line.id).toMatch(/^[A-Z]/);
    expect(said, line.id).not.toMatch(/[<>[\]\u0900-\u097F]/);
    if (!/^(word|rhyme)_/.test(line.id)) expect(said).toBe(line.en);
  }
  expect(clipFor("h1", "en")).toBe("/audio/en_h1.mp3");
  expect(clipFor("h1", "hi")).toBe("/audio/h1.mp3");
});

test("players can choose English only when every English clip is in the game", () => {
  const missing = story.filter(l => !existsSync(new URL(`../public${clipFor(l.id, "en")}`, import.meta.url)));
  if (ENGLISH_READY) expect(missing.map(l => l.id)).toEqual([]);
});

test("English words rhyme too, and are the ones on the cards", () => {
  expect([0, 1, 2, 3, 4, 5].map(i => wordOf(`rhyme_${i}`, "en"))).toEqual(["Kite", "Night", "Light", "Fight", "Sight", "Bite"]);
  expect([0, 1, 2, 3, 4, 5].map(i => wordOf(`word_${i}`, "en").toLowerCase())).toEqual([0, 1, 2, 3, 4, 5].map(i => story.find(l => l.id === `word_${i}`)!.en));
  expect(wordOf("word_0", "hi")).toBe("दीपक");
});

test("a choice in English is kept apart from one in Hindi", () => {
  const { shown, target } = dealWhisper();
  const hindi = { test: "whisper" as const, shown, target, picked: target }, english = named(hindi, "en");
  expect(named(hindi, "hi")).toEqual(hindi);
  expect(readChoice(english)).toEqual(english);
  expect(splitLanguage(english.target)).toEqual(["en", target]);
  expect(readChoice({ ...english, target })).toBeNull(); // never a mixture
  const results = report([hindi, english, { ...english, picked: "en_word_0", target: "en_word_1" }]);
  expect([results.hi.whisper.length, results.en.whisper.length]).toEqual([1, target === "word_1" ? 1 : 2]);
});

test("the chosen language is remembered", () => {
  expect(parse(null).language).toBe("hi");
  expect(parse('{"language":"en"}').language).toBe("en");
  expect(parse('{"language":"fr"}').language).toBe("hi");
});

test("he listens in the language he speaks, so he can recognise himself", async () => {
  const form = new FormData();
  for (const [k, v] of Object.entries({ audio: toWav(new Float32Array(16000)), playId: "p", language: "en", recent: '["King... who is there behind you?"]' })) form.set(k, v);
  const heard = await (await listen(new Request("http://localhost/api/listen", { method: "POST", body: form }))).json();
  expect(transcribe.mock.calls[0].slice(1)).toEqual(["transcribe", "en-IN"]);
  expect(heard.echo).toBe(true);
});

const line = { emotion: "angry", en: "First you said the body is nothing. Now you love ashes?" };
test("an English attack needs no Hindi, but follows the same rules", () => {
  expect(cleanAttack(line, undefined, "en")).toEqual({ text: `<angry>${line.en}`, plain: line.en, en: line.en, language: "en" });
  for (const en of ["", "Too short", "Meera is wrong, is she not?", "[LAUGH] You are wrong about it all.", "तुम ग़लत हो, और यह सच है राजा।", "a ".repeat(130)]) {
    expect(cleanAttack({ ...line, en }, undefined, "en"), en).toBeNull();
  }
});

test("the writer is asked for English only", async () => {
  askJson.mockResolvedValue({ thought: "x", lines: [line] });
  await writeAttack({ askJson, yesEach } as unknown as Sarvam, "contradiction", { earlier: "a b c", now: "d e f" }, undefined, 1, "en");
  const [rules, , schema] = askJson.mock.calls[0];
  expect(rules).not.toMatch(/Hindi|"hi"|[\u0900-\u097F]/);
  expect(JSON.stringify(schema)).not.toContain('"hi"');
  expect(Object.values(yesEach.mock.calls.at(-1)![1]).join(" ")).not.toMatch(/Hindi|subtitle/);
});

test("an English attack is performed in English", async () => {
  askJson.mockResolvedValue({ thought: "x", lines: [line] });
  const body = JSON.stringify({ playId: "p", earlier: "The body is nothing.", now: "Loving her ashes matters.", language: "en" });
  const reply = await (await attack(new Request("http://localhost/api/attack", { method: "POST", body }))).json();
  expect(reply).toMatchObject({ said: "", en: line.en, voice: "performed" });
  expect((speak.mock.calls[0] as unknown[])[0]).toMatchObject({ text: `<angry>${line.en}`, language: "en" });
});

test("each language is offered in its own script", () => {
  expect(EVERY_LANGUAGE.map(l => LANGUAGES[l].label)).toEqual(["हिन्दी", "English", "తెలుగు"]);
});
