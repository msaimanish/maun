/** True for a player who asked their browser to save data. */
export const saving = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

/** Runs a job when the browser has nothing better to do. Returns a way to cancel it. */
export function whenIdle(job: () => void): () => void {
  if (typeof requestIdleCallback !== "function") {
    const timer = setTimeout(job, 3000);
    return () => clearTimeout(timer);
  }
  const id = requestIdleCallback(job, { timeout: 8000 });
  return () => cancelIdleCallback(id);
}

/** What the speech detector fetches when a tale begins. */
const DETECTOR = ["silero_vad_v5.onnx", "ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs", "vad.worklet.bundle.min.js"];
let fetched = false;

/** Puts the speech detector in the browser's store, one file at a time, so the tale doesn't wait for it. If one fails, it's fetched later as usual. */
export async function fetchDetector() {
  if (fetched) return;
  fetched = true;
  for (const file of DETECTOR) await fetch(`/vad/${file}`, { priority: "low" }).then(reply => reply.arrayBuffer()).catch(() => {});
}
