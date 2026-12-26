import { existsSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import { POST as attack } from "../app/api/attack/route";
import { POST as listen } from "../app/api/listen/route";
import { cleanAttack, writeAttack } from "../lib/attack";
import { readChoice } from "../lib/choice";
import type { Sarvam } from "../lib/sarvam";
import { parse } from "../lib/settings";
import { clipFor, ENGLISH_READY, LANGUAGES, lineById, meaningOf, named, offered, saidIn, splitLanguage, story, TELUGU_READY, wordOf } from "../lib/story";
import { report } from "../lib/stats";
import { wordsOf } from "../lib/tale";
import { toWav } from "../lib/wav";
import { dealRhyme, dealWhisper } from "../lib/whisper";
import telugu from "../story/telugu.json";

const askJson = vi.fn(), yes = vi.fn(), speak = vi.fn(), transcribe = vi.fn(), yesEach = vi.fn();
vi.mock("../lib/server", () => ({ getSarvam: () => ({ askJson, yes, yesEach, speak, transcribe }), getDb: () => ({ countCall: async () => true }) }));
const line = { emotion: "angry", te: "మొదట శరీరం ఏమీ కాదన్నావు. ఇప్పుడు బూడిదను ప్రేమిస్తున్నావా?", en: "First you said the body is nothing. Now you love ashes?" };
beforeEach(() => {
  vi.resetAllMocks();
  yes.mockResolvedValue(0.8);
  speak.mockResolvedValue("QQ==");
  askJson.mockResolvedValue({ thought: "x", lines: [line] });
  yesEach.mockImplementation(async (_: unknown, q: object) => Object.fromEntries(Object.keys(q).map(k => [k, 0.9])));
});

test("every line can be performed in Telugu", () => {
  expect(Object.keys(telugu).sort()).toEqual(story.map(l => l.id).sort());
  for (const [id, text] of Object.entries(telugu)) {
    const said = saidIn(id, "te");
    expect(said, id).toMatch(/[\u0C00-\u0C7F]/);
    expect(said, id).not.toMatch(/[A-Za-z<>[\]\u0900-\u097F]/);
    for (const e of text.match(/<[^>]*>/g) ?? []) expect(["<happy>", "<sad>", "<angry>", "<fear>", "<confused>", "<whisper>", "<shout>"], id).toContain(e);
    for (const s of text.match(/\[[^\]]*\]/g) ?? []) expect(["[LAUGH]", "[CRY]", "[SIGH]", "[COUGH]"], id).toContain(s);
  }
  expect(clipFor("h1", "te")).toBe("/audio/te_h1.mp3");
});

test("players can choose Telugu only when every Telugu clip is in the game", () => {
  const missing = story.filter(l => !existsSync(new URL(`../public${clipFor(l.id, "te")}`, import.meta.url)));
  if (TELUGU_READY) expect(missing.map(l => l.id)).toEqual([]);
});

test("each language has its own switch, and all of them show while developing", () => {
  expect(offered(false)).toEqual(["hi", ...(ENGLISH_READY ? ["en"] : []), ...(TELUGU_READY ? ["te"] : [])]);
  expect(offered(true)).toEqual(["hi", "en", "te"]);
  expect(LANGUAGES.te.label).toBe("తెలుగు");
});

test("the words on the Telugu cards are all different, and each has its own meaning", () => {
  for (const set of ["word", "rhyme"]) {
    const ids = [0, 1, 2, 3, 4, 5].map(i => `${set}_${i}`);
    expect(new Set(ids.map(id => wordOf(id, "te"))).size).toBe(6);
    expect(new Set(ids.map(id => meaningOf(id, "te"))).size).toBe(6);
    for (const id of ids) expect(wordOf(id, "te")).toMatch(/^[\u0C00-\u0C7F]+$/);
  }
  const rhymes = [0, 1, 2, 3, 4, 5].map(i => wordOf(`rhyme_${i}`, "te"));
  expect(new Set(rhymes.map(w => w.slice(1))).size).toBe(1); // only the first letter differs
  expect(rhymes.map((w, i) => `${w} ${meaningOf(`rhyme_${i}`, "te")}`)).toEqual(["వారం week", "భారం burden", "కారం chilli", "దారం thread", "హారం garland", "సారం essence"]);
  expect(meaningOf("word_0", "te")).toBe("lamp");
  expect(meaningOf("rhyme_0", "hi")).toBe(lineById("rhyme_0").en);
  expect(meaningOf("word_0", "en")).toBe(""); // it would only repeat the word
});

test("a choice in Telugu is kept apart from the other two", () => {
  for (const { shown, target } of [dealWhisper(), dealRhyme()]) {
    const hindi = { test: "whisper" as const, shown, target, picked: target }, english = named(hindi, "en"), mine = named(hindi, "te");
    expect(mine.target).toBe(`te_${target}`);
    expect(readChoice(mine)).toEqual(mine);
    expect(splitLanguage(mine.target)).toEqual(["te", target]);
    expect(readChoice({ ...mine, picked: english.picked })).toBeNull(); // never a mixture
    expect(readChoice({ ...mine, shown: [...mine.shown.slice(1), shown[0]] })).toBeNull();
    const results = report([hindi, english, english, mine, mine, mine]), test = target.startsWith("rhyme") ? "rhyme" : "whisper";
    expect((["hi", "en", "te"] as const).map(l => results[l][test].map(r => [r.name, r.total]))).toEqual([[[target, 1]], [[target, 2]], [[target, 3]]]);
  }
});

test("the choice of Telugu is remembered", () => {
  expect(parse('{"language":"te"}').language).toBe("te");
  expect(parse('{"language":"toString"}').language).toBe("hi");
});

test("the screen shows his own words, with English beneath", () => {
  const view = { line: "h3", attack: null };
  expect(wordsOf(view, "te")).toEqual({ said: saidIn("h3", "te"), en: lineById("h3").en });
  expect(wordsOf(view, "hi")?.said).toBe(saidIn("h3", "hi"));
  expect(wordsOf(view, "en")).toEqual({ said: "", en: lineById("h3").en }); // never the same words twice
  const own = { said: line.te, en: line.en, audio: "", voice: "performed" as const, kind: "contradiction" as const };
  expect(wordsOf({ line: "b1", attack: own }, "te")).toEqual({ said: line.te, en: line.en });
});

test("he listens in Telugu, so he can recognise himself", async () => {
  const form = new FormData();
  for (const [k, v] of Object.entries({ audio: toWav(new Float32Array(16000)), playId: "p", language: "te", recent: JSON.stringify(["రాజా... నీ వెనుక ఎవరున్నారు?"]) })) form.set(k, v);
  const ask = async () => (await listen(new Request("http://localhost/api/listen", { method: "POST", body: form }))).json();
  transcribe.mockResolvedValue("నీ వెనుక ఎవరున్నారు");
  expect((await ask()).echo).toBe(true);
  expect(transcribe.mock.calls[0].slice(1)).toEqual(["transcribe", "te-IN"]);
  transcribe.mockResolvedValue("నాకు తెలియదు");
  expect(await ask()).toEqual({ spoke: true, text: "నాకు తెలియదు" });
});

test("a Telugu attack follows the same rules as a Hindi one", () => {
  expect(cleanAttack(line, undefined, "te")).toEqual({ text: `<angry>${line.te}`, plain: line.te, en: line.en, language: "te" });
  const bad = {
    "too short": "కాదు?", "too long": `${"రాజా ".repeat(60)}?`, "Latin letters": "modata sariram emi kadannavu?", "a sound tag": `[LAUGH] ${line.te}`,
    "another script": "पहले तुमने कहा शरीर कुछ नहीं। अब राख से प्रेम?", "a name": "మొదట మీరాను వదిలేశావు. ఇప్పుడు బూడిదా?",
    "too polite": "మొదట మీరు శరీరం ఏమీ కాదన్నారు. ఇప్పుడు బూడిదా?", "a woman's ending": "మొదట ఒక మాట, ఇప్పుడు ఇంకో మాట. నువ్వు మాట తప్పేదానివా?",
    "no question": "మొదట శరీరం ఏమీ కాదన్నావు. ఇప్పుడు బూడిదే గొప్పదంటున్నావు.",
  };
  for (const [why, te] of Object.entries(bad)) expect(cleanAttack({ ...line, te }, undefined, "te"), why).toBeNull();
  expect(cleanAttack({ ...line, emotion: "lust" }, undefined, "te")).toBeNull();
  expect(cleanAttack({ emotion: "angry", en: line.en }, undefined, "te")).toBeNull();
});

test("everyday Telugu isn't mistaken for a name or a woman", () => {
  for (const te of ["అందరూ అలాగే చేస్తారు, నువ్వూ అంతేనా?", "శరీరం మాయమైపోతుందన్నావు. మరి బూడిద ఎందుకు?", "నువ్వు ఆడుతున్నావా, నిజమే చెబుతున్నావా?"]) {
    expect(cleanAttack({ ...line, te }, ["The body is nothing."], "te"), te).not.toBeNull();
  }
});

test("a Telugu question that ends like a statement gets its question mark back", () => {
  for (const te of ["మొదట శరీరం ఏమీ కాదన్నావు. ఇప్పుడు బూడిదను ప్రేమిస్తున్నావా.", "శరీరం ఏమీ కాదన్నావు. మరి బూడిద ఎందుకు।"]) {
    expect(cleanAttack({ ...line, te }, undefined, "te")?.plain).toBe(`${te.slice(0, -1)}?`);
  }
});

test("he can't turn \"the one who\" into a woman in Telugu either", () => {
  const woman = { ...line, te: "మొదట శరీరం ఏమీ కాదన్నావు. ఇప్పుడు ఏడ్చే స్త్రీ గెలుస్తుందా?" };
  expect(cleanAttack(woman, ["The body is nothing.", "The one who weeps wins."], "te")).toBeNull();
  expect(cleanAttack(woman, ["The body is nothing.", "A woman should choose."], "te")).not.toBeNull();
});

test("the writer is asked for Telugu, with an English subtitle that is checked", async () => {
  for (const kind of ["contradiction", "challenge"] as const) {
    await writeAttack({ askJson, yesEach } as unknown as Sarvam, kind, { earlier: "a b c", now: "d e f" }, undefined, 1, "te");
    const [rules, , schema] = askJson.mock.calls.at(-1)!;
    expect(rules).toMatch(/^te: ".*[\u0C00-\u0C7F]/m); // the example
    expect(rules).toContain("నువ్వు");
    // "First you said" accuses him of changing his mind, so it's only for when he has.
    expect(rules.includes("మొదట")).toBe(kind === "contradiction");
    expect(rules).not.toMatch(/Hindi|"?hi"?:|[\u0900-\u097F]/);
    expect(schema.properties.lines.items.required).toEqual(["emotion", "te", "en"]);
    const [state, questions] = yesEach.mock.calls.at(-1)!;
    expect(state).toMatchObject({ line_1: line.te, subtitle_1: line.en });
    expect(Object.values(questions).join(" ")).toMatch(/Telugu.*subtitle_1/);
    expect(Object.values(questions).join(" ")).not.toContain("Hindi");
  }
});

test("a Telugu attack is performed in Telugu, and comes back with English", async () => {
  const body = JSON.stringify({ playId: "p", earlier: "The body is nothing.", now: "Loving her ashes matters.", language: "te" });
  const reply = await (await attack(new Request("http://localhost/api/attack", { method: "POST", body }))).json();
  expect(reply).toEqual({ said: line.te, en: line.en, audio: "QQ==", voice: "performed", kind: "contradiction" });
  expect(speak.mock.calls[0][0]).toMatchObject({ text: `<angry>${line.te}`, plain: line.te, language: "te" });
});
