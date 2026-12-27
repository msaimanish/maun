import type { Scene } from "./game";

/**
 * What the home screen is showing. The menu decides it, and the 3D world moves to match.
 * "gate" waits for the first tap, "menu" is at rest, "leaving" is the moment after a night is chosen,
 * and the others are the choice the player is pointing at.
 */
export type HomeView = "gate" | "menu" | "begin" | "quick" | "second" | "chapters" | "settings" | "leaving";

export type Item = "begin" | "quick" | "second" | "chapters" | "settings" | "about";
export type Entry = { item: Item; name: string; about: string; view: HomeView; closed?: boolean };

/** How long the scene takes to go black after a night is chosen. */
export const LEAVING = 1200;
/** When he laughs, counted from the first tap. His eyes light at the same moment. */
export const LAUGH_AT = 3800;
/** A tap or key after this long hurries his arrival, which then runs this many times faster. The 3D world does the same. */
const HURRY_AFTER = 400, HURRY = 4;

/** Calls `laugh` as his eyes light, or sooner if the player hurries him. Returns a way to cancel it. */
export function onEyes(laugh: () => void, page: Pick<Window, "addEventListener" | "removeEventListener"> = window): () => void {
  const from = Date.now();
  const cancel = () => {
    clearTimeout(timer);
    page.removeEventListener("pointerdown", hurry);
    page.removeEventListener("keydown", hurry);
  };
  const now = () => {
    cancel();
    laugh();
  };
  const hurry = () => {
    const since = Date.now() - from;
    if (since <= HURRY_AFTER) return;
    cancel();
    timer = setTimeout(now, (LAUGH_AT - since) / HURRY);
  };
  let timer = setTimeout(now, LAUGH_AT);
  page.addEventListener("pointerdown", hurry);
  page.addEventListener("keydown", hurry);
  return cancel;
}

/** The first three choices are the game. The rest are help. */
export const NIGHTS = 3;
/** The choices on the menu. A night that hasn't been earned is shown closed, with the reason. */
export function entries(reached: readonly Scene[]): Entry[] {
  const closed = !reached.includes("secondIntro");
  return [
    { item: "begin", name: "Begin", about: "Five minutes, with your voice", view: "begin" },
    { item: "quick", name: "Quick Play", about: "90 seconds, no microphone", view: "quick" },
    { item: "second", name: "The second night", about: closed ? "Win the first to open it" : "A harder three minutes", view: "second", closed },
    ...(reached.length ? [{ item: "chapters", name: "Chapters", about: "Start from a tale you have reached", view: "chapters" } as const] : []),
    { item: "settings", name: "Settings", about: "Sound, words and picture", view: "settings" },
    { item: "about", name: "About", about: "How it works, and what it saves", view: "menu" },
  ];
}

/** The next choice up or down. Past the end, it comes round again. */
export const stepTo = (count: number, at: number, by: number) => (at + by + count) % count;

type Now = {
  entered: boolean;
  /** The choice being pointed at, or "menu". */
  looked: HomeView;
  /** A panel that is open. */
  panel: HomeView | null;
  /** The night that was chosen, while the microphone question is up. */
  asking: HomeView | null;
  leaving: boolean;
};
export function homeView({ entered, looked, panel, asking, leaving }: Now): HomeView {
  if (!entered) return "gate";
  if (leaving) return "leaving";
  return asking ?? panel ?? looked;
}
