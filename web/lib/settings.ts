import { readLanguage, type Language } from "./story";

export type Settings = {
  /** What Betaal speaks. It's chosen on the first screen, because a tale can't change halfway. */
  language: Language;
  /** How loud Betaal is, up to 1. The studio levelled the lines, so nothing goes above that. */
  voices: number;
  /** How loud the wind and footsteps are, up to 1. */
  forest: number;
  /** How loud the music is, up to 1. */
  music: number;
  /** "auto" starts sharp and eases off if the screen isn't smooth. */
  graphics: "auto" | "best" | "fast";
  brightness: number;
  /** "auto" keeps still for anyone whose device asks for less motion. */
  camera: "auto" | "moving" | "still";
  words: "both" | "english";
  large: boolean;
};

export const DEFAULTS: Settings = { language: "hi", voices: 1, forest: 1, music: 0.7, graphics: "auto", brightness: 1, camera: "auto", words: "both", large: false };
/** The game is played by ear, so his voice can be soft but never off. */
export const QUIETEST = 0.1, DARKEST = 0.7, BRIGHTEST = 1.6;

/** Reads what was stored last time. Anything missing or broken goes back to its default. */
export function parse(stored: string | null): Settings {
  let was: Record<string, unknown> = {};
  try {
    was = JSON.parse(stored ?? "{}") ?? {};
  } catch {}
  const number = (key: "voices" | "forest" | "music" | "brightness", least: number, most: number) => {
    const value = was[key];
    return typeof value === "number" && Number.isFinite(value) ? Math.min(most, Math.max(least, value)) : DEFAULTS[key];
  };
  const oneOf = <T extends string>(key: keyof Settings, ...allowed: T[]) => allowed.find(a => a === was[key]) ?? (DEFAULTS[key] as T);
  return {
    language: readLanguage(was.language),
    voices: number("voices", QUIETEST, 1),
    forest: number("forest", 0, 1),
    music: number("music", 0, 1),
    graphics: oneOf("graphics", "auto", "best", "fast"),
    brightness: number("brightness", DARKEST, BRIGHTEST),
    camera: oneOf("camera", "auto", "moving", "still"),
    words: oneOf("words", "both", "english"),
    large: was.large === true,
  };
}

const KEY = "maun-settings";
type Box = Pick<Storage, "getItem" | "setItem">;

/** Kept in the browser, so nothing about the player is sent anywhere. Works without storage too. */
export function settingsStore(box: () => Box) {
  let now: Settings | null = null;
  const told = new Set<() => void>();
  const get = (): Settings => {
    if (now) return now;
    try {
      now = parse(box().getItem(KEY));
    } catch {
      now = DEFAULTS;
    }
    return now;
  };
  return {
    get,
    set(change: Partial<Settings>) {
      now = { ...get(), ...change };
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
export const settings = settingsStore(() => localStorage);
