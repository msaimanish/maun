const SECONDS = 0.11;

/** A soft snap, like an ember settling. It plays when the flame moves to another choice. */
export function ember(rate: number, random = Math.random): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.round(SECONDS * rate));
  const smooth = 1 - Math.exp((-2 * Math.PI * 1800) / rate); // takes the hiss off
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    low += smooth * (random() * 2 - 1 - low);
    const snap = low * Math.exp(-t / 0.012) + 0.35 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t / 0.022);
    out[i] = 0.075 * snap * Math.min(1, t / 0.002);
  }
  return out;
}
