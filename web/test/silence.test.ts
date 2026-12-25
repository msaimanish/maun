import { expect, test } from "vitest";
import { didSpeak } from "../lib/silence";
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
