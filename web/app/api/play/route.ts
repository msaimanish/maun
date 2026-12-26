import { getDb } from "../../../lib/server";

const MODES = ["full", "quick", "second"];

/** Starts a play. Without one, the game still runs, but nothing reaches Sarvam. */
export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const asked = (body as { mode?: unknown } | null)?.mode;
    const playId = await getDb().startPlay(MODES.find(m => m === asked) ?? "full");
    return Response.json(playId ? { playId } : { full: true });
  } catch (e) {
    console.error("play:", e instanceof Error ? e.message : e);
    return Response.json({ full: true });
  }
}
