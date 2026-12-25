import "server-only";
import { makeSarvam } from "./sarvam";

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

let sarvam: ReturnType<typeof makeSarvam> | undefined;

/** Reads the settings the first time it's needed, so the site still builds and plays without them. */
export function getSarvam() {
  return (sarvam ??= makeSarvam({
    key: setting("SARVAM_API_KEY"),
    performedModel: setting("TTS_MODEL"),
    fastModel: setting("FAST_TTS_MODEL"),
  }));
}
