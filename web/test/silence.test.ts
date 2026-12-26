import { expect, test } from "vitest";
import { didSpeak } from "../lib/silence";
import { lineById, plain } from "../lib/story";
const line = "राजा... तुम्हारे पीछे कौन है?";
test("coughs and hums are not speech", () => {
  for (const t of ["", "  ", "...", "Hmm.", "हम्म", "a"]) expect(didSpeak(t, [line])).toBe(false);
});
test("real words in any language are speech", () => {
  for (const t of ["who is there", "हाँ", "ఎవరు", "no"]) expect(didSpeak(t, [line])).toBe(true);
});
test("Betaal's own voice coming back is not speech", () => {
  expect(didSpeak("तुम्हारे पीछे कौन है", [line])).toBe(false);
});
test("a reply that shares one word with the line is still speech", () => {
  expect(didSpeak("मुझे नहीं पता कौन है वहाँ", [line])).toBe(true);
});
test("laughing isn't speaking, but yes is", () => {
  for (const t of ["हा हा हा हा।", "Ha ha ha ha.", "Hahaha", "hehe", "हाहाहा"]) expect(didSpeak(t, [line]), t).toBe(false);
  for (const t of ["हाँ", "he", "ha ha who is it"]) expect(didSpeak(t, [line]), t).toBe(true);
});
test("hums and laughs in Telugu script aren't speech, but words are", () => {
  for (const t of ["హ్మ్", "హమ్మ్.", "ఉమ్", "ఆహ్", "హ హ హ", "హాహాహా", "హ హా హా హహ్", "హీ హీ"]) expect(didSpeak(t, []), t).toBe(false);
  for (const t of ["అవును", "కాదు", "హా హా ఎవరు", "హాయి"]) expect(didSpeak(t, []), t).toBe(true);
});
test("snippets of his own voice, cut mid-word, are not speech", () => {
  // what Saaras heard in 0.9-second cuts of the first tale
  const cuts: [string, string][] = [
    ["नगर में 2।", "h1"], ["2 दोस्त रहते थे।", "h1"], ["का विवाह सूरज।", "h2"], ["सूरज से हुआ।", "h2"],
    ["तुम्हारे पीछे।", "h3"], ["पीछे कौन है?", "h3"], ["में डाकू टूट।", "h4"], ["टूट पड़े।", "h4"],
    ["भी बोली।", "h6"], ["सिर को ध.", "h6"], ["अंधेरे में।", "h7"], ["मीरा ने।", "h7"],
    ["आ रही है ना?", "h8"], ["हा हा हा हा।", "h8"],
  ];
  const wrong = cuts.filter(([heard, id]) => didSpeak(heard, [plain(lineById(id).text)]));
  expect(wrong).toEqual([]);
});
