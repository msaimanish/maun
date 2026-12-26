import english from "../story/english.json";
import data from "../story/story.json";
import telugu from "../story/telugu.json";
import type { Scene } from "./game";

/** The language Betaal speaks. The player may answer in any. */
export type Language = "hi" | "en" | "te";
/** Players can choose English once every English clip has been approved. A test checks they are all there. */
export const ENGLISH_READY = true;
/** The same, for Telugu. */
export const TELUGU_READY = false;

export type Line = {
  id: string;
  scene: Scene | "any" | "quick";
  role: string;
  kind: "tell" | "trick" | "walk" | "react" | "saved" | "test";
  pos: string;
  text: string;
  en: string;
};

export const story = data as Line[];

/** The words that rhyme in Telugu aren't the Hindi ones, so they mean other things. */
const TELUGU_RHYMES = { rhyme_0: "week", rhyme_1: "burden", rhyme_2: "chilli", rhyme_3: "thread", rhyme_4: "garland", rhyme_5: "essence" };

const byId = new Map(story.map(l => [l.id, l]));

export function lineById(id: string): Line {
  const line = byId.get(id);
  if (!line) throw new Error(`No line called ${id}`);
  return line;
}

/** The words alone, without the acting tags. */
export function plain(text: string): string {
  return text.replace(/<[^>]*>|\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
}

/** What Betaal says on his own in a scene. Reactions, saved lines and test clips are played when needed. */
export function linesFor(scene: Scene): Line[] {
  return story.filter(l => l.scene === scene && ["tell", "trick", "walk"].includes(l.kind));
}

type Spoken = {
  /** What we call it, and what the player taps to choose it. */
  name: string;
  label: string;
  ready: boolean;
  /** What he says for every line, with the acting tags. */
  lines: Record<string, string>;
  /** What a word on a card means, where it isn't what story.json says. */
  meanings?: Record<string, string>;
};
export const LANGUAGES: Record<Language, Spoken> = {
  hi: { name: "Hindi", label: "हिन्दी", ready: true, lines: Object.fromEntries(story.map(l => [l.id, l.text])) },
  en: { name: "English", label: "English", ready: ENGLISH_READY, lines: english },
  te: { name: "Telugu", label: "తెలుగు", ready: TELUGU_READY, lines: telugu, meanings: TELUGU_RHYMES },
};
export const EVERY_LANGUAGE = Object.keys(LANGUAGES) as Language[];

/** The languages on the first screen. All of them show while developing. */
export const offered = (developing: boolean) => EVERY_LANGUAGE.filter(l => developing || LANGUAGES[l].ready);

/** Anything we don't know is Hindi. */
export const readLanguage = (raw: unknown): Language => EVERY_LANGUAGE.find(l => l === raw) ?? "hi";

/** The words he says for a line, in the language he's speaking. */
export const saidIn = (id: string, language: Language) => plain(LANGUAGES[language].lines[id]);

/** He says each word of the hearing test twice. The button needs it once. */
export const wordOf = (id: string, language: Language) => saidIn(id, language).split(/[.\s…]+/)[0];

/** What that word means, for the small print under it. Empty in English, where it would say the same thing twice. */
export const meaningOf = (id: string, language: Language) => (language === "en" ? "" : LANGUAGES[language].meanings?.[id] ?? lineById(id).en);

/** The first clips were Hindi, so those have no mark. */
const mark = (id: string, language: Language) => (language === "hi" ? id : `${language}_${id}`);
export const clipFor = (id: string, language: Language) => `/audio/${mark(id, language)}.mp3`;

/** A choice as it's saved. Each language has its own clips, so their results mustn't mix. */
export function named<C extends { shown: string[]; target: string; picked: string }>(choice: C, language: Language): C {
  const own = (id: string) => mark(id, language);
  return { ...choice, shown: choice.shown.map(own), target: own(choice.target), picked: own(choice.picked) };
}

export function splitLanguage(id: string): [Language, string] {
  const language = EVERY_LANGUAGE.find(l => id.startsWith(`${l}_`));
  return language ? [language, id.slice(3)] : ["hi", id];
}
