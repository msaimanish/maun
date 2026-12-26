const SECONDS = 9.6, STEP = 0.6, FADE = 0.5;

/** Quiet wind, with soft footsteps if he is being carried. It is made from noise and loops without a click. */
export function walkSound(rate: number, random = Math.random, steps = true): Float32Array<ArrayBuffer> {
  const length = Math.round(SECONDS * rate), fade = Math.round(FADE * rate);
  const wind = new Float32Array(length + fade);
  const smooth = 1 - Math.exp((-2 * Math.PI * 320) / rate); // keeps only the low rumble
  let low = 0, lower = 0;
  for (let i = 0; i < wind.length; i++) {
    low += smooth * (random() * 2 - 1 - low);
    lower += smooth * (low - lower);
    const gust = 0.65 + 0.35 * Math.sin((2 * Math.PI * 2 * i) / length);
    wind[i] = lower * gust * 0.22;
  }
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    // The start is mixed with what follows the end, so the join can't be heard.
    const mix = Math.min(1, i / fade);
    out[i] = i < fade ? wind[i] * Math.sqrt(mix) + wind[length + i] * Math.sqrt(1 - mix) : wind[i];
  }
  if (!steps) return out;
  for (let n = 0; n < Math.round(SECONDS / STEP); n++) {
    const from = Math.round((n * STEP + 0.1) * rate), size = 0.03 * (0.75 + 0.5 * random());
    let thud = 0;
    for (let i = 0; i < 0.16 * rate; i++) {
      const t = i / rate;
      thud += 0.12 * (random() * 2 - 1 - thud);
      out[from + i] += size * 2.5 * thud * Math.min(1, t / 0.008) * Math.exp(-t / 0.035);
    }
  }
  return out;
}
