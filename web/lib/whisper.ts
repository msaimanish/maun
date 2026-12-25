import { shuffle } from "./grief";

const WORDS = ["word_0", "word_1", "word_2", "word_3", "word_4", "word_5"];

/** Six words in random order, and the one he will whisper. */
export function dealWhisper(random = Math.random): { shown: string[]; target: string } {
  return { shown: shuffle(WORDS, random), target: WORDS[Math.floor(random() * WORDS.length)] };
}
