// The rules of the game, with no sound, screen or network. Every scene change goes through next().

export type Scene =
  | "intro" | "heads" | "headsRiddle" | "whisper" | "suitors" | "grief" | "suitorsDeeds" | "suitorsRiddle"
  | "attack" | "defence" | "finale" | "finalRiddle" | "won" | "lost"
  | "quickIntro" | "quickHeads" | "quickSuitors" | "quickEnd"
  | "secondIntro" | "promise" | "promiseRiddle" | "rhyme" | "warning" | "freed";
/** "second" is the second night, for players who won the first. */
export type Mode = "full" | "quick" | "second";
export type Rule = "silent" | "speak" | "touch" | "none";
export type State = { scene: Scene; torches: number; finalTries: number; restarted: boolean; mode: Mode };
export type Event =
  | { type: "done" }
  | { type: "spoke" }
  | { type: "answered"; ok: boolean }
  | { type: "touched"; correct: boolean }
  | { type: "silenceHeld" };

const MAX_TORCHES = 3;

const RULES: Record<Scene, Rule> = {
  intro: "none", heads: "silent", headsRiddle: "speak", whisper: "touch", suitors: "silent", grief: "touch",
  suitorsDeeds: "silent", suitorsRiddle: "speak", attack: "silent", defence: "speak", finale: "silent",
  finalRiddle: "silent", won: "none", lost: "none",
  quickIntro: "none", quickHeads: "speak", quickSuitors: "speak", quickEnd: "none",
  secondIntro: "none", promise: "silent", promiseRiddle: "speak", rhyme: "touch", warning: "silent", freed: "none",
};

const ORDERS: Record<Mode, Scene[]> = {
  full: [
    "intro", "heads", "headsRiddle", "whisper", "suitors", "grief", "suitorsDeeds", "suitorsRiddle",
    "attack", "defence", "finale", "finalRiddle", "won",
  ],
  // Ninety seconds: two riddles, then his attack.
  quick: ["quickIntro", "quickHeads", "quickSuitors", "attack", "quickEnd"],
  // He attacks here with what they said the night before.
  second: ["secondIntro", "promise", "promiseRiddle", "rhyme", "attack", "defence", "warning", "freed"],
};
const ENDS: Scene[] = ["won", "lost", "quickEnd", "freed"];

export const isEnd = (scene: Scene) => ENDS.includes(scene);

// Losing the last torch goes back to the start of the act. Scenes not listed restart at themselves.
const ACT_START: Partial<Record<Scene, Scene>> = { grief: "suitors", suitorsDeeds: "suitors" };

/** A night starts at its beginning, or at any of its own scenes. */
export function start(mode: Mode = "full", from?: Scene): State {
  return { scene: from && ORDERS[mode].includes(from) ? from : ORDERS[mode][0], torches: MAX_TORCHES, finalTries: 0, restarted: false, mode };
}

export function ruleFor(scene: Scene): Rule {
  return RULES[scene];
}

function advance(state: State, torches = state.torches): State {
  const order = ORDERS[state.mode];
  return { ...state, scene: order[order.indexOf(state.scene) + 1], torches, restarted: false };
}

/** Returns the same object when the event doesn't fit the scene, so nothing changes. */
export function next(state: State, event: Event): State {
  const { scene, torches } = state;
  const rule = ruleFor(scene);

  if (isEnd(scene)) return state;

  // The last riddle has its own rules: silence wins, and torches don't matter.
  if (scene === "finalRiddle") {
    if (event.type === "silenceHeld") return advance(state);
    if (event.type === "spoke") {
      return state.finalTries === 0 ? { ...state, finalTries: 1 } : { ...state, scene: "lost" };
    }
    return state;
  }

  switch (event.type) {
    case "done":
      return rule === "silent" || rule === "none" ? advance(state) : state;
    case "spoke":
      if (rule !== "silent" && rule !== "touch") return state;
      if (torches > 1) return { ...state, torches: torches - 1 };
      return { ...state, scene: ACT_START[scene] ?? scene, torches: 1, restarted: true };
    case "answered":
      if (rule !== "speak") return state;
      return advance(state, event.ok ? torches : Math.max(1, torches - 1));
    case "touched":
      if (rule !== "touch") return state;
      // Only a whispered word relights a torch. Grief never changes them: a wrong choice may be the voice's fault.
      return advance(state, scene !== "grief" && event.correct ? Math.min(MAX_TORCHES, torches + 1) : torches);
    case "silenceHeld":
      return state;
  }
}
