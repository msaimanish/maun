import english from "../story/english.json";
import data from "../story/story.json";
import type { Scene } from "./game";

/** The language Betaal speaks. The player may answer in any. */
export type Language = "hi" | "en";
/** Players can choose English once every English clip has been approved. A test checks they are all there. */
export const ENGLISH_READY = false;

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

/** The words he says for a line, in the language he's speaking. */
export const saidIn = (id: string, language: Language) => plain(language === "en" ? (english as Record<string, string>)[id] : lineById(id).text);

/** He says each word of the hearing test twice. The button needs it once. */
export const wordOf = (id: string, language: Language) => saidIn(id, language).split(/[.\s…]+/)[0];

const mark = (id: string, language: Language) => (language === "en" ? `en_${id}` : id);
export const clipFor = (id: string, language: Language) => `/audio/${mark(id, language)}.mp3`;

/** A choice as it's saved. The two languages are different clips, so their results mustn't mix. */
export function named<C extends { shown: string[]; target: string; picked: string }>(choice: C, language: Language): C {
  const own = (id: string) => mark(id, language);
  return { ...choice, shown: choice.shown.map(own), target: own(choice.target), picked: own(choice.picked) };
}

export const splitLanguage = (id: string): [Language, string] => (id.startsWith("en_") ? ["en", id.slice(3)] : ["hi", id]);
