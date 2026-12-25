// Copies the speech detector's files into public/vad. They're too big to keep in the repository.
import { copyFileSync, mkdirSync } from "node:fs";

const to = new URL("../public/vad/", import.meta.url);
const files = {
  "@ricky0123/vad-web/dist": ["silero_vad_v5.onnx", "vad.worklet.bundle.min.js"],
  "onnxruntime-web/dist": ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"],
};
mkdirSync(to, { recursive: true });
for (const [folder, names] of Object.entries(files)) {
  for (const name of names) copyFileSync(new URL(`../node_modules/${folder}/${name}`, import.meta.url), new URL(name, to));
}
