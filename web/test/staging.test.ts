import { expect, test } from "vitest";
import { story } from "../lib/story";
import { CHAINS, isStaged, leadAt, tableauAt, type Doll } from "../lib/staging";

const SUITORS: Doll[] = ["suitor1", "suitor2", "suitor3"];

test("every line has something to see", () => {
  for (const { id } of story) expect(isStaged(id), id).toBe(true);
});
test("the whispered word can't be guessed from the picture", () => {
  const looks = [0, 1, 2, 3, 4, 5].map(i => tableauAt(`word_${i}`, 1));
  looks.push(...[0, 1, 2, 3, 4, 5].map(i => tableauAt(`rhyme_${i}`, 1)));
  for (const look of looks) expect(look).toEqual(looks[0]);
});
test("the three men look alike while they grieve, whatever they feel", () => {
  const clips = story.filter(l => l.id.startsWith("grief_")).map(l => l.id);
  expect(clips.length).toBeGreaterThan(8);
  for (const id of clips) expect(tableauAt(id, 2)).toEqual(tableauAt(clips[0], 0));
  const { cast } = tableauAt(clips[0], 0);
  const [a, b, c] = SUITORS.map(s => ({ ...cast[s]!, at: cast[s]!.at[1] }));
  expect(b).toEqual(a);
  expect(c).toEqual(a);
  expect(SUITORS.map(s => cast[s]!.at[0])).toEqual([-1.7, 0, 1.7]);
});
test("the heads are switched, and stay switched for the riddle", () => {
  expect(tableauAt("h6", 9).heads).toEqual({ suraj: { ground: [-0.55, 1.1] }, chandan: { ground: [0.65, 1.25] } });
  expect(tableauAt("h7", 0).heads.suraj).toHaveProperty("ground");
  expect(tableauAt("h10", 0).heads).toEqual({ suraj: { on: "chandan" }, chandan: { on: "suraj" } });
});
test("Quick Play shows the switched heads and the three men too", () => {
  expect(tableauAt("z1", 9).heads).toEqual({ suraj: { on: "chandan" }, chandan: { on: "suraj" } });
  expect(Object.keys(tableauAt("z2", 99).cast)).toEqual(expect.arrayContaining(["maya", ...SUITORS]));
  expect(tableauAt("z2", 0).heads).toEqual({});
});
test("starting an act again puts everyone back", () => {
  expect(tableauAt("h1", 0).heads).toEqual({});
  expect(Object.keys(tableauAt("s1", 0).cast)).not.toContain("meera");
  expect(tableauAt("s1", 0).props).toEqual({});
});
test("he can interrupt any line without losing the tale", () => {
  for (const line of CHAINS.flat()) {
    const tale = tableauAt(line, Infinity), laugh = tableauAt("r1", 0, line);
    expect(laugh.cast, line).toEqual(tale.cast);
    expect(laugh.betaal).toEqual({ mode: "ride" });
  }
});
test("someone who loses a head keeps their body on stage", () => {
  for (const line of CHAINS.flat()) {
    const { cast, heads } = tableauAt(line, Infinity);
    for (const [who, where] of Object.entries(heads)) {
      expect(cast, line).toHaveProperty(who);
      if ("on" in where) expect(cast, line).toHaveProperty(where.on);
    }
  }
});
test("nobody stands inside anybody else", () => {
  for (const line of CHAINS.flat()) {
    const spots = Object.entries(tableauAt(line, Infinity).cast);
    spots.forEach(([a, p], i) => spots.slice(i + 1).forEach(([b, q]) => {
      expect(Math.hypot(p.at[0] - q.at[0], p.at[1] - q.at[1]), `${line}: ${a} and ${b}`).toBeGreaterThan(0.6);
    }));
  }
});
test("the title shows the King meeting him, and the first line begins from there", () => {
  const title = tableauAt(null, 0), first = tableauAt("i1", 0);
  expect(title.betaal).toEqual({ mode: "hang" });
  expect(title.cast.king).toBeDefined();
  expect(first).toMatchObject({ place: title.place, betaal: title.betaal, cast: { king: title.cast.king } });
});
test("whoever a line is about is on stage", () => {
  for (const line of CHAINS.flat()) for (let t = 0; t < 9; t += 0.5) {
    const lead = leadAt(line, t);
    if (lead) expect(tableauAt(line, t).cast, `${line} at ${t}`).toHaveProperty(lead);
  }
});
test("where people look gives no answer away", () => {
  for (const line of ["h10", "s9", "f7", "c11", "z1", "z2", "w2", "word_1", "grief_0_sad", "grief_2_angry"]) expect(leadAt(line, 9), line).toBe(null);
});
test("the same moment is the same picture, so nothing is worked out twice", () => {
  expect(tableauAt("h4", 1)).toBe(tableauAt("h4", 2));
  expect(tableauAt("h4", 1)).not.toBe(tableauAt("h4", 2.4));
  expect(tableauAt("r1", 0, "h4")).not.toBe(tableauAt("r1", 0, "s4"));
});
