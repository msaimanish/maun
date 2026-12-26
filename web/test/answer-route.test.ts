import { beforeEach, expect, test, vi } from "vitest";
import { POST } from "../app/api/answer/route";
import { toWav } from "../lib/wav";

const transcribe = vi.fn(), askJson = vi.fn(), yes = vi.fn(), countCall = vi.fn();
vi.mock("../lib/server", () => ({ getSarvam: () => ({ transcribe, askJson, yes }), getDb: () => ({ countCall }) }));
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  countCall.mockResolvedValue(true);
  transcribe.mockResolvedValue("The one with the head, because he remembers.");
  askJson.mockResolvedValue({ english: "The one with the head.", belief: "Memory makes a person." });
  yes.mockResolvedValue(0.8);
});
async function answer(fields: Record<string, string | Blob>) {
  const form = new FormData();
  for (const [k, v] of Object.entries({ playId: "p", riddle: "heads", ...fields })) form.set(k, v);
  const reply = await POST(new Request("http://localhost/api/answer", { method: "POST", body: form }));
  return { status: reply.status, body: await reply.json() };
}
const audio = (seconds: number) => toWav(new Float32Array(seconds * 16000));
const ACCEPTED = { status: 200, body: { ok: true, belief: null, english: "" } };

test("an answer is judged and its belief comes back", async () => {
  const judged = { ok: true, belief: "Memory makes a person.", english: "The one with the head." };
  expect((await answer({ audio: audio(1) })).body).toEqual(judged);
  expect((await answer({ text: "the head" })).body).toEqual(judged);
  expect(transcribe).toHaveBeenCalledOnce();
});
test("Quick Play's riddles are accepted", async () => {
  for (const riddle of ["quickHeads", "quickSuitors"]) expect((await answer({ text: "the head", riddle })).status).toBe(200);
});
test("the second night's riddle is accepted", async () => {
  expect((await answer({ text: "the thief", riddle: "promise" })).status).toBe(200);
});
test("every call it makes counts", async () => {
  await answer({ text: "the head" });
  await answer({ audio: audio(1) });
  await answer({ audio: audio(28) });
  expect(countCall.mock.calls).toEqual([["p", 2], ["p", 3], ["p", 5]]);
});
test("over the limit, or with the database down, he accepts the answer and no credits are spent", async () => {
  countCall.mockResolvedValueOnce(false);
  expect(await answer({ audio: audio(1) })).toEqual(ACCEPTED);
  countCall.mockRejectedValueOnce(new Error("down"));
  expect(await answer({ audio: audio(1) })).toEqual(ACCEPTED);
  expect(transcribe).not.toHaveBeenCalled();
});
test("the accusation comes along with a defence, cut to a sensible length", async () => {
  await answer({ text: "because", riddle: "defence", accusation: "Now ashes?" });
  expect(yes.mock.calls[0][0].accusation).toBe("Now ashes?");
  await answer({ text: "because", riddle: "defence", accusation: "a".repeat(900) });
  expect(yes.mock.calls[1][0].accusation).toHaveLength(300);
});
test("odd requests cost nothing", async () => {
  const odd: Record<string, string | Blob>[] = [{}, { text: " " }, { audio: "not a file" }, { audio: new Blob([new Uint8Array(1_100_000)]) }, { text: "x", riddle: "other" }];
  for (const fields of odd) expect((await answer(fields)).status).toBe(400);
  expect(countCall).not.toHaveBeenCalled();
});
