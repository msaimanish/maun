import { readChoice } from "../../../lib/choice";
import { getDb } from "../../../lib/server";

/** Saves which clip the player touched. No voices, names or answers. */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const playId = (body as { playId?: unknown } | null)?.playId;
  const choice = readChoice(body);
  if (typeof playId !== "string" || !choice) return Response.json({ ok: false }, { status: 400 });
  try {
    await getDb().saveChoice(playId, choice);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("choice:", e instanceof Error ? e.message : e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
