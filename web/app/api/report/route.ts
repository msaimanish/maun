import { createHash, timingSafeEqual } from "node:crypto";
import { getDb } from "../../../lib/server";
import { report } from "../../../lib/stats";

/** Compares in constant time, so the reply's speed gives nothing away. */
function rightKey(given: string): boolean {
  const key = process.env.REPORT_KEY;
  if (!key) return false;
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(given), hash(key));
}

/** Players' results. The key comes in a header, because addresses end up in logs and browser history. */
export async function GET(request: Request) {
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!rightKey(given)) return new Response("Not found", { status: 404 });
  try {
    return Response.json(report(await getDb().readChoices()), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("report:", e instanceof Error ? e.message : e);
    return new Response("The results couldn't be read", { status: 500 });
  }
}
