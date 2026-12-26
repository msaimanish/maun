/** The time of a typical frame, in milliseconds. A hiccup or two makes no difference. */
export const middle = (frames: number[]) => [...frames].sort((a, b) => a - b)[frames.length >> 1];

/** How many pixels to draw for each point on the screen, so that a frame fits in a sixtieth of a second. */
export const sharper = (now: number, frame: number, least: number) =>
  Math.max(least, now * Math.min(0.9, Math.max(0.6, Math.sqrt(17 / frame))));
