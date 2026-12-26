import type { Scene } from "./game";

/** What the ending card says, in the player's own voice, because they are the one who shares it. */
export type Keepsake = { title: string; beliefs: string[]; reply: string | null };

const TITLES: Partial<Record<Scene, string>> = {
  won: "I stayed silent, and won", lost: "Betaal flew back to his tree", freed: "Betaal walks beside me now",
  quickEnd: "I answered a ghost",
};

/** Null when he learned nothing, because then there's nothing worth keeping. */
export function keepsake(scene: Scene, beliefs: string[], reply: string | null): Keepsake | null {
  const own = [...new Set(beliefs.map(b => b.trim()).filter(Boolean))].slice(-3);
  const title = TITLES[scene];
  return title && own.length ? { title, beliefs: own, reply } : null;
}

/** Splits text into lines that fit. A word too long for a line gets one to itself. */
export function wrap(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && measure(longer) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}
