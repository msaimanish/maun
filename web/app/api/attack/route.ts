import { attackKind, CONFLICT, firstReady, writeAttack } from "../../../lib/attack";
import { getDb, getSarvam } from "../../../lib/server";
import voices from "../../../story/voices.json";

export const maxDuration = 60;

const CALLS = 7; // one to compare, up to four to write and check, up to two voices
const LONGEST = 300;
const SAVED = { saved: true };

const readBelief = (field: unknown) => (typeof field === "string" && field.trim() && field.length <= LONGEST ? field.trim() : null);

/** Turns the player's two beliefs into one spoken line. If anything goes wrong, he uses a saved one. */
export async function POST(request: Request) {
  const began = performance.now();
  const spent = () => performance.now() - began;
  const body = (await request.json().catch(() => null)) as { playId?: unknown; earlier?: unknown; now?: unknown } | null;
  const earlier = readBelief(body?.earlier), now = readBelief(body?.now);
  if (!earlier || !now) return Response.json({ error: "Send two beliefs" }, { status: 400 });
  try {
    if (!(await getDb().countCall(String(body?.playId ?? ""), CALLS))) return Response.json(SAVED);
    const sarvam = getSarvam();
    const kind = attackKind(await sarvam.yes({ belief_1: earlier, belief_2: now }, CONFLICT));
    const line = await writeAttack(sarvam, kind, { earlier, now }, () => spent() < 10_000);
    // The browser gives up after 30 seconds, so leave the fast voice time to step in.
    const left = Math.min(20_000, 25_000 - spent());
    if (!line || left < 0) return Response.json(SAVED);
    const { clip, voice } = await firstReady(
      sarvam.speak(line, voices.betaal, "performed", AbortSignal.timeout(left)),
      () => sarvam.speak(line, voices.betaal, "fast", AbortSignal.timeout(10_000)),
      left,
    );
    return Response.json({ hi: line.plain, en: line.en, audio: clip, voice, kind });
  } catch (e) {
    console.error("attack:", e instanceof Error ? e.message : "failed");
    return Response.json(SAVED);
  }
}
