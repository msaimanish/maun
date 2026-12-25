import { story } from "./story";
import type { Choice } from "./tale";

const WORDS = story.filter(l => l.id.startsWith("word_")).map(l => l.id);
const GRIEFS = story.filter(l => l.id.startsWith("grief_")).map(l => l.id);
const partsOf = (id: string) => id.split("_");

/** Accepts only choices the game could really have offered, because this data goes in the report. */
export function readChoice(raw: unknown): Choice | null {
  const { test, shown, target, picked } = (raw ?? {}) as Record<string, unknown>;
  if (!Array.isArray(shown) || typeof target !== "string" || typeof picked !== "string") return null;
  if (!shown.includes(target) || !shown.includes(picked)) return null;
  const clips = new Set<string>(shown);

  if (test === "whisper") {
    if (shown.length !== WORDS.length || !WORDS.every(w => clips.has(w))) return null;
  } else if (test === "grief") {
    if (shown.length !== 3 || !shown.every(id => GRIEFS.includes(id)) || !target.endsWith("_sad")) return null;
    // three different voices, three different feelings
    if ([1, 2].some(part => new Set(shown.map(id => partsOf(id)[part])).size !== 3)) return null;
  } else {
    return null;
  }
  return { test, shown, target, picked };
}
