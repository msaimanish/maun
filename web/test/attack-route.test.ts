import { beforeEach, expect, test, vi } from "vitest";
import { POST } from "../app/api/attack/route";
import { SarvamError } from "../lib/sarvam";

const askJson = vi.fn(), yes = vi.fn(), yesEach = vi.fn(), speak = vi.fn(), countCall = vi.fn();
vi.mock("../lib/server", () => ({ getSarvam: () => ({ askJson, yes, yesEach, speak }), getDb: () => ({ countCall }) }));
const hi = "पहले तुमने कहा शरीर कुछ नहीं। अब राख से प्रेम?", en = "First the body was nothing. Now you love ashes?";
const SAVED = { status: 200, body: { saved: true } };
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  countCall.mockResolvedValue(true);
  yes.mockResolvedValue(0.8);
  askJson.mockResolvedValue({ clash: "x", lines: [{ emotion: "angry", hi, en }] });
  yesEach.mockImplementation(async (_: unknown, q: object) => Object.fromEntries(Object.keys(q).map(k => [k, 0.9])));
  speak.mockResolvedValue("QQ==");
});
async function attack(body: unknown) {
  const reply = await POST(new Request("http://localhost/api/attack", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
  return { status: reply.status, body: await reply.json() };
}
const good = { playId: "p", earlier: "The body is nothing.", now: "Loving her ashes matters." };

test("two beliefs become a performed attack", async () => {
  expect(await attack(good)).toEqual({ status: 200, body: { said: hi, en, audio: "QQ==", voice: "performed", kind: "contradiction" } });
  expect(speak).toHaveBeenCalledOnce();
  expect(speak.mock.calls[0].slice(0, 3)).toMatchObject([{ text: `<angry>${hi}`, plain: hi }, "mukul_hi_suspense", "performed"]);
  expect(countCall).toHaveBeenCalledOnce();
});
test("beliefs that fit together are only challenged", async () => {
  yes.mockResolvedValue(0.2);
  yesEach.mockImplementation(async (_: unknown, q: object) => Object.fromEntries(Object.keys(q).map(k => [k, k.startsWith("accuses") ? 0.1 : 0.9])));
  expect((await attack(good)).body.kind).toBe("challenge");
});
test("Prism compares what they said as well as what they believe", async () => {
  await attack({ ...good, saidEarlier: "The head, of course.", saidNow: "a".repeat(400) });
  expect(yes.mock.calls[0][0]).toEqual({ belief_1: `${good.earlier} (He said: The head, of course.)`, belief_2: `${good.now} (He said: ${"a".repeat(300)})` });
  await attack({ ...good, saidEarlier: 7, saidNow: " " });
  expect(yes.mock.calls[1][0]).toEqual({ belief_1: good.earlier, belief_2: good.now });
});
test("if the performed voice fails, the fast one speaks", async () => {
  speak.mockRejectedValueOnce(new SarvamError(422));
  expect((await attack(good)).body.voice).toBe("fast");
  expect(speak.mock.calls[1][2]).toBe("fast");
});
test("if anything else fails, a saved line plays and nothing about the error gets out", async () => {
  for (const broken of [yes, askJson, yesEach]) {
    broken.mockRejectedValueOnce(new SarvamError(500));
    expect(await attack(good)).toEqual(SAVED);
  }
  speak.mockRejectedValue(new Error("the secret model"));
  expect(await attack(good)).toEqual(SAVED);
  countCall.mockRejectedValueOnce(new Error("down"));
  expect(await attack(good)).toEqual(SAVED);
});
test("no good line means a saved one, with no voice paid for", async () => {
  yesEach.mockResolvedValue({});
  expect(await attack(good)).toEqual(SAVED);
  expect(speak).not.toHaveBeenCalled();
  expect(console.error).toHaveBeenCalledWith("attack:", "no line was good enough");
});
test("over the limit, no credits are spent", async () => {
  countCall.mockResolvedValue(false);
  expect(await attack(good)).toEqual(SAVED);
  expect(yes).not.toHaveBeenCalled();
});
test("odd requests cost nothing", async () => {
  for (const odd of ["{", "null", { ...good, now: "" }, { ...good, now: null }, { ...good, earlier: 7 }, { ...good, now: "a".repeat(301) }]) {
    expect((await attack(odd)).status).toBe(400);
  }
  expect(countCall).not.toHaveBeenCalled();
});
