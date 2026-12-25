export type Emotion = "sad" | "happy" | "angry";
export type GriefCard = { voice: 0 | 1 | 2; emotion: Emotion; clip: string };

export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Who stands left, front and right, and how each one feels. Only the sad one's grief is real. */
export function dealGrief(random = Math.random): GriefCard[] {
  // Shuffled apart, so no voice or place gives the answer away.
  const emotions = shuffle<Emotion>(["sad", "happy", "angry"], random);
  return shuffle([0, 1, 2] as const, random).map((voice, i) => ({
    voice, emotion: emotions[i], clip: `grief_${voice}_${emotions[i]}`,
  }));
}
