import { splitLanguage, story } from "./story";
import type { Choice } from "./tale";
import { WORD_SETS } from "./whisper";

const GRIEFS = story.filter(l => l.id.startsWith("grief_")).map(l => l.id);
const partsOf = (id: string) => id.split("_");

/** Accepts only choices the game could really have offered, because this data goes in the report. */
export function readChoice(raw: unknown): Choice | null {
  const { test, shown, target, picked } = (raw ?? {}) as Record<string, unknown>;
  if (!Array.isArray(shown) || typeof target !== "string" || typeof picked !== "string") return null;
  if (!shown.every(id => typeof id === "string") || !shown.includes(target) || !shown.includes(picked)) return null;
  // All the clips are in one language, and the rest is checked the same way for both.
  if (new Set(shown.map(id => splitLanguage(id)[0])).size !== 1) return null;
  const [cards, right] = [shown.map(id => splitLanguage(id)[1]), splitLanguage(target)[1]];
  const clips = new Set<string>(cards);

  if (test === "whisper") {
    if (!WORD_SETS.some(words => cards.length === words.length && words.every(w => clips.has(w)))) return null;
  } else if (test === "grief") {
    if (cards.length !== 3 || !cards.every(id => GRIEFS.includes(id)) || !right.endsWith("_sad")) return null;
    // three different voices, three different feelings
    if ([1, 2].some(part => new Set(cards.map(id => partsOf(id)[part])).size !== 3)) return null;
  } else {
    return null;
  }
  return { test, shown, target, picked };
}
