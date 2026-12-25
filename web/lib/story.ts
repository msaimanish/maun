import data from "../story/story.json";
import type { Scene } from "./game";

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
