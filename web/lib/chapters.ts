import type { Mode, Scene } from "./game";

/** Where a player can start again. `opens` is the scene they must have reached first. */
export type Chapter = { from: Scene; mode: Mode; opens: Scene; title: string; about: string };

export const CHAPTERS: Chapter[] = [
  { from: "heads", mode: "full", opens: "heads", title: "The switched heads", about: "Two friends, one wife and a mistake in the dark" },
  { from: "whisper", mode: "full", opens: "whisper", title: "The whispered word", about: "He flies off, and tests your ears" },
  { from: "suitors", mode: "full", opens: "suitors", title: "The three suitors", about: "One of them truly grieves. Then he turns on you" },
  { from: "finale", mode: "full", opens: "finale", title: "The last riddle", about: "Two footprints in the sand" },
  { from: "secondIntro", mode: "second", opens: "won", title: "The second night", about: "A promise, a thief and harder words" },
  { from: "warning", mode: "second", opens: "warning", title: "The yogi's sword", about: "Betaal tells you a truth" },
];

const KEY = "maun-reached";
type Box = Pick<Storage, "getItem" | "setItem">;

/** The chapters this browser has opened. Nothing about it is sent anywhere, and it works without storage. */
export function progressStore(box: () => Box) {
  let now: readonly Scene[] | null = null;
  const told = new Set<() => void>();
  const get = (): readonly Scene[] => {
    if (now) return now;
    let was: unknown;
    try {
      was = JSON.parse(box().getItem(KEY) ?? "[]");
    } catch {}
    return (now = Array.isArray(was) ? CHAPTERS.map(c => c.from).filter(scene => was.includes(scene)) : []);
  };
  return {
    get,
    /** Call with every scene that plays. */
    reach(scene: Scene) {
      const opened = CHAPTERS.filter(c => (c.opens === scene || c.from === scene) && !get().includes(c.from));
      if (!opened.length) return;
      now = [...get(), ...opened.map(c => c.from)];
      try {
        box().setItem(KEY, JSON.stringify(now));
      } catch {}
      told.forEach(tell => tell());
    },
    subscribe(tell: () => void) {
      told.add(tell);
      return () => void told.delete(tell);
    },
  };
}
export const progress = progressStore(() => localStorage);
