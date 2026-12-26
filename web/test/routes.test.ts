import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as choice } from "../app/api/choice/route";
import { POST as play } from "../app/api/play/route";
import { GET as report } from "../app/api/report/route";

const db = { startPlay: vi.fn(), countCall: vi.fn(), saveChoice: vi.fn(), readChoices: vi.fn() };
vi.mock("../lib/server", () => ({ getDb: () => db }));
beforeEach(() => { vi.resetAllMocks(); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllEnvs(); });

const post = (body: unknown) => new Request("http://localhost/x", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
const ask = (key?: string) => report(new Request("http://localhost/api/report", { headers: key === undefined ? {} : { authorization: `Bearer ${key}` } }));

test("a play gets an ID, or is told the day is full", async () => {
  db.startPlay.mockResolvedValueOnce("abc").mockResolvedValueOnce("def").mockResolvedValueOnce(null);
  expect(await (await play(post({ mode: "quick" }))).json()).toEqual({ playId: "abc" });
  expect(db.startPlay).toHaveBeenCalledWith("quick");
  await play(post({ mode: "second" }));
  expect(db.startPlay).toHaveBeenLastCalledWith("second");
  expect(await (await play(post({ mode: "<script>" }))).json()).toEqual({ full: true });
  expect(db.startPlay).toHaveBeenLastCalledWith("full");
});
test("if the database is down the game still starts, without spending credits", async () => {
  db.startPlay.mockRejectedValue(new Error("down"));
  expect(await (await play(post(""))).json()).toEqual({ full: true });
});
test("only choices the game can make are saved", async () => {
  const good = { test: "grief", shown: ["grief_0_sad", "grief_1_happy", "grief_2_angry"], target: "grief_0_sad", picked: "grief_1_happy" };
  expect(await (await choice(post({ playId: "abc", ...good }))).json()).toEqual({ ok: true });
  expect(db.saveChoice).toHaveBeenCalledWith("abc", good);
  for (const bad of ["{", { playId: "abc", ...good, picked: "x" }, { ...good, playId: 7 }]) {
    expect((await choice(post(bad))).status).toBe(400);
  }
  expect(db.saveChoice).toHaveBeenCalledOnce();
});
test("the report hides itself without the right key", async () => {
  vi.stubEnv("REPORT_KEY", "right-key");
  for (const key of [undefined, "", "wrong", "right-keyy", "RIGHT-KEY"]) expect((await ask(key)).status).toBe(404);
  vi.stubEnv("REPORT_KEY", "");
  expect((await ask("")).status).toBe(404);
  expect(db.readChoices).not.toHaveBeenCalled();
});
test("the right key shows every test", async () => {
  vi.stubEnv("REPORT_KEY", "right-key");
  db.readChoices.mockResolvedValue([
    { test: "whisper", target: "word_0", picked: "word_0" }, { test: "whisper", target: "rhyme_1", picked: "rhyme_0" },
  ]);
  const reply = await ask("right-key");
  expect(reply.headers.get("cache-control")).toBe("no-store");
  expect((await reply.json()).hi).toMatchObject({
    whisper: [{ name: "word_0", right: 1, total: 1 }], grief: [],
    rhyme: [{ name: "rhyme_1", right: 0, total: 1, mistakenFor: { rhyme_0: 1 } }], // a harder test, so it is counted apart
  });
});
