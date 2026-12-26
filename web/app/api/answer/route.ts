import { readAnswer, type Answer, type Riddle } from "../../../lib/beliefs";
import { clipWeight, readClip } from "../../../lib/clip";
import { getDb, getSarvam } from "../../../lib/server";

export const maxDuration = 40;

const RIDDLES: Riddle[] = ["heads", "suitors", "quickHeads", "quickSuitors", "promise", "defence"];
const READING = 2; // one call finds the belief, one judges the reason
const ACCEPTED: Answer = { ok: true, belief: null, english: "" };

/** Did the player give a reason, and what do they believe? If anything goes wrong, he accepts the answer. */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const riddle = RIDDLES.find(r => r === form?.get("riddle"));
  const audio = readClip(form?.get("audio") ?? null);
  const typed = form?.get("text");
  const text = typeof typed === "string" ? typed.trim() : "";
  const accused = form?.get("accusation");
  const accusation = typeof accused === "string" ? accused.slice(0, 300) : undefined;
  if (!form || !riddle || (!audio && !text)) return Response.json({ error: "Send a riddle, and audio or text" }, { status: 400 });
  try {
    const weight = READING + (audio ? clipWeight(audio) : 0);
    if (!(await getDb().countCall(String(form.get("playId") ?? ""), weight))) return Response.json(ACCEPTED);
    return Response.json(await readAnswer(getSarvam(), riddle, { ...(audio ? { audio } : { text }), accusation }));
  } catch (e) {
    console.error("answer:", e instanceof Error ? e.message : e);
    return Response.json(ACCEPTED);
  }
}
