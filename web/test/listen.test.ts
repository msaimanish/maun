import { beforeEach, expect, test, vi } from "vitest";
import { POST } from "../app/api/listen/route";
import { SarvamError } from "../lib/sarvam";
import { toWav } from "../lib/wav";

const transcribe = vi.fn();
vi.mock("../lib/server", () => ({ getSarvam: () => ({ transcribe }) }));
beforeEach(() => { transcribe.mockReset(); });

async function listen(fields: Record<string, string | Blob> = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries({ audio: toWav(new Float32Array(16000)), playId: "p", recent: "[]", ...fields })) form.set(k, v);
  const reply = await POST(new Request("http://localhost/api/listen", { method: "POST", body: form }));
  return { status: reply.status, body: await reply.json() };
}
const SILENT = { status: 200, body: { spoke: false, text: "" } };

test("words count as speaking", async () => {
  transcribe.mockResolvedValue("कौन है वहाँ");
  expect((await listen()).body).toEqual({ spoke: true, text: "कौन है वहाँ" });
  expect(transcribe.mock.calls[0].slice(1)).toEqual(["transcribe", "hi-IN"]);
});
test("his own voice coming back does not", async () => {
  transcribe.mockResolvedValue("तुम्हारे पीछे कौन है");
  expect((await listen({ recent: JSON.stringify(["राजा... तुम्हारे पीछे कौन है?"]) })).body.spoke).toBe(false);
});
test("when Sarvam fails, the player stayed silent", async () => {
  transcribe.mockRejectedValue(new SarvamError(500));
  expect(await listen()).toEqual(SILENT);
});
test("odd requests are treated as silence and cost nothing", async () => {
  expect(await listen({ audio: "not a file" })).toEqual(SILENT);
  expect(await listen({ audio: new Blob([new Uint8Array(1_100_000)]) })).toEqual(SILENT);
  expect(await listen({ recent: "{" })).toEqual(SILENT);
  expect(transcribe).not.toHaveBeenCalled();
});
