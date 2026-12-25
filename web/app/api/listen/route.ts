import { getSarvam } from "../../../lib/server";
import { didSpeak } from "../../../lib/silence";

const MOST_BYTES = 1_000_000; // about 31 seconds, just over what the browser sends

/** Did the player speak? If anything goes wrong, they stayed silent. */
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const audio = form.get("audio");
    const recent: unknown = JSON.parse(String(form.get("recent") ?? "[]"));
    if (!(audio instanceof Blob) || audio.size > MOST_BYTES || !Array.isArray(recent)) throw new Error("Odd request");
    // Asking for Hindi keeps snippets of Betaal's own voice in his script, so they can be recognised.
    // A player speaking any other language still comes back as words, spelled in Hindi letters.
    const text = await getSarvam().transcribe(audio, "transcribe", "hi-IN");
    const spoke = didSpeak(text, recent.slice(0, 10).map(String));
    return Response.json({ spoke, text: spoke ? text : "" });
  } catch (e) {
    console.error("listen:", e instanceof Error ? e.message : e);
    return Response.json({ spoke: false, text: "" });
  }
}
