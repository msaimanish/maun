import { expect, test, vi } from "vitest";
import { makeSarvam, SarvamError } from "../lib/sarvam";
import { toWav } from "../lib/wav";

function fake(reply: unknown, status = 200) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(reply), { status }));
  const sarvam = makeSarvam({ key: "k", performedModel: "performed-id", fastModel: "fast-id", fetch: fetch as never });
  return { sarvam, sent: () => ({ url: fetch.mock.calls[0][0], init: fetch.mock.calls[0][1], body: fetch.mock.calls[0][1].body }) };
}
const line = { text: "<angry>राजा!", plain: "राजा!" };

test("speech goes to Saaras V4 as a file", async () => {
  const { sarvam, sent } = fake({ transcript: "who is there" });
  expect(await sarvam.transcribe(toWav(new Float32Array(1600)), "translate")).toBe("who is there");
  expect(sent().url).toBe("https://api.sarvam.ai/speech-to-text");
  const form = sent().body as FormData;
  expect([form.get("model"), form.get("mode"), form.get("language_code")]).toEqual(["saaras:v4", "translate", "unknown"]);
  expect((form.get("file") as File).size).toBe(44 + 3200);
});
test("the performed voice gets tags, the fast voice does not", async () => {
  const a = fake({ audios: ["QQ=="] });
  expect(await a.sarvam.speak(line, "mukul_hi_suspense", "performed")).toBe("QQ==");
  expect(JSON.parse(a.sent().body as string)).toMatchObject({ model: "performed-id", text: "<angry>राजा!", language_code: "hi-IN" });
  const b = fake({ audios: ["QQ=="] });
  await b.sarvam.speak(line, "mukul_hi_suspense", "fast");
  expect(JSON.parse(b.sent().body as string)).toMatchObject({ model: "fast-id", text: "राजा!" });
});
test("Prism returns one probability", async () => {
  const { sarvam, sent } = fake({ answers: { q: { type: "noul", noul: 0.72 } } });
  expect(await sarvam.yes({ belief_1: "a", belief_2: "b" }, "Do they conflict?")).toBe(0.72);
  expect(sent().url).toBe("https://api.sarvam.ai/v2/systemone");
});
test("Sarvam 105B replies are parsed", async () => {
  const { sarvam } = fake({ choices: [{ message: { content: '{"belief":"x"}' } }] });
  expect(await sarvam.askJson("s", "u", {})).toEqual({ belief: "x" });
});
test("errors keep their status", async () => {
  await expect(fake({}, 422).sarvam.yes({}, "q")).rejects.toMatchObject({ status: 422 });
  await expect(fake({}, 422).sarvam.yes({}, "q")).rejects.toBeInstanceOf(SarvamError);
});
