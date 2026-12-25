import { beforeEach, expect, test, vi } from "vitest";
import { POST } from "../app/api/listen/route";
import { SarvamError } from "../lib/sarvam";
import { toWav } from "../lib/wav";

const transcribe = vi.fn();
const countCall = vi.fn();
vi.mock("../lib/server", () => ({ getSarvam: () => ({ transcribe }), getDb: () => ({ countCall }) }));
beforeEach(() => { transcribe.mockReset(); countCall.mockReset(); countCall.mockResolvedValue(true); });

async function listen(fields: Record<string, string | Blob> = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries({ audio: toWav(new Float32Array(16000)), playId: "p", recent: "[]", ...fields })) form.set(k, v);
  const reply = await POST(new Request("http://localhost/api/listen", { method: "POST", body: form }));
  return { status: reply.status, body: await reply.json() };
}
// "failed" lets the game accept an answer it couldn't hear, because that isn't the player's fault.
const SILENT = { status: 200, body: { spoke: false, text: "", failed: true } };

test("words count as speaking", async () => {
  transcribe.mockResolvedValue("कौन है वहाँ");
  expect((await listen()).body).toEqual({ spoke: true, text: "कौन है वहाँ" });
  expect(transcribe.mock.calls[0].slice(1)).toEqual(["transcribe", "hi-IN"]);
});
test("his own voice coming back does not", async () => {
  transcribe.mockResolvedValue("तुम्हारे पीछे कौन है");
  const heard = await listen({ recent: JSON.stringify(["राजा... तुम्हारे पीछे कौन है?"]) });
  expect(heard.body).toEqual({ spoke: false, text: "", echo: true }); // so the game can ask for headphones
});
test("a cough is not his echo", async () => {
  transcribe.mockResolvedValue("हम्म");
  expect((await listen({ recent: JSON.stringify(["हम्म... तुम्हारे पीछे कौन है?"]) })).body).toEqual({ spoke: false, text: "" });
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
test("over the limit nobody is accused and no credits are spent", async () => {
  countCall.mockResolvedValue(false);
  expect(await listen()).toEqual(SILENT);
  countCall.mockRejectedValue(new Error("database down"));
  expect(await listen()).toEqual(SILENT);
  expect(transcribe).not.toHaveBeenCalled();
});
test("a long clip counts as more calls", async () => {
  transcribe.mockResolvedValue("");
  await listen();
  await listen({ audio: toWav(new Float32Array(28 * 16000)) });
  expect(countCall.mock.calls).toEqual([["p", 1], ["p", 3]]);
});
