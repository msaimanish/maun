import { shuffle } from "./grief";

const WORDS = ["word_0", "word_1", "word_2", "word_3", "word_4", "word_5"];
/** The second night's words differ only in their first sound, and a whisper hides the difference between "p" and "b". */
const RHYMES = ["rhyme_0", "rhyme_1", "rhyme_2", "rhyme_3", "rhyme_4", "rhyme_5"];
export const WORD_SETS = [WORDS, RHYMES];

type Deal = { shown: string[]; target: string };
const deal = (words: string[], random: () => number): Deal => ({ shown: shuffle(words, random), target: words[Math.floor(random() * words.length)] });

/** Six words in random order, and the one he will whisper. */
export const dealWhisper = (random = Math.random) => deal(WORDS, random);
export const dealRhyme = (random = Math.random) => deal(RHYMES, random);
export const isRhyme = (id: string) => RHYMES.includes(id);
