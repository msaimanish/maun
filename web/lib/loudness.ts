/** How much to turn a clip up or down to match the recorded lines. The same sum as level() in studio/sounds.py. */
export function gainFor(samples: Float32Array, rate: number, target = 0.1, peak = 0.9): number {
  const size = Math.floor(0.04 * rate);
  const powers: number[] = [];
  let highest = 0;
  for (let at = 0; at + size < samples.length; at += size >> 1) {
    let sum = 0;
    for (let i = at; i < at + size; i++) sum += samples[i] ** 2;
    powers.push(sum / size);
  }
  for (const s of samples) highest = Math.max(highest, Math.abs(s));
  const most = powers.reduce((a, b) => Math.max(a, b), 0);
  if (!most) return 1;
  const loud = powers.filter(p => p > 0.15 ** 2 * most); // leaves out the pauses
  return Math.min(target / Math.sqrt(loud.reduce((a, b) => a + b, 0) / loud.length), peak / highest);
}
