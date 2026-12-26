import { clipWeight, readClip } from "../../../lib/clip";
import { getDb, getSarvam } from "../../../lib/server";
import { whoSpoke } from "../../../lib/silence";
import { readLanguage } from "../../../lib/story";

/** Did the player speak? If anything goes wrong, they stayed silent. */
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const audio = readClip(form.get("audio"));
    const recent: unknown = JSON.parse(String(form.get("recent") ?? "[]"));
    if (!audio || !Array.isArray(recent)) throw new Error("Odd request");
    if (!(await getDb().countCall(String(form.get("playId") ?? ""), clipWeight(audio)))) throw new Error("No calls left");
    // Asking for the language he speaks keeps snippets of Betaal's own voice in his script, so they can be recognised.
    // A player speaking any other language still comes back as words, spelled in that script.
    const text = await getSarvam().transcribe(audio, "transcribe", `${readLanguage(form.get("language"))}-IN`);
    const who = whoSpoke(text, recent.slice(0, 10).map(String));
    return Response.json({ spoke: who === "player", text: who === "player" ? text : "", ...(who === "echo" && { echo: true }) });
  } catch (e) {
    console.error("listen:", e instanceof Error ? e.message : e);
    return Response.json({ spoke: false, text: "", failed: true });
  }
}
