const QUIET = 0.002, PIECE = 0.02, PAUSE = 0.05;
const WORDS = 0.6; // the laugh has begun by this share of the clip. Pauses after it are inside the laugh

/** When a clip starts again after the longest pause that isn't inside the laugh, in seconds. In "You spoke! [LAUGH]", that is where the laugh begins. 0 if there's no real pause. */
export function afterPause(samples: Float32Array, rate: number): number {
  const size = Math.round(PIECE * rate);
  let quiet = 0, longest = PAUSE, found = 0;
  let begun = false; // the quiet before his first word isn't a pause
  for (let from = 0; from + size <= samples.length * WORDS; from += size) {
    let sum = 0;
    for (let i = from; i < from + size; i++) sum += samples[i] ** 2;
    if (Math.sqrt(sum / size) < QUIET) {
      quiet += PIECE;
      continue;
    }
    if (begun && quiet > longest) [longest, found] = [quiet, from / rate];
    begun = true;
    quiet = 0;
  }
  return found;
}
