import { beforeEach, expect, test, vi } from "vitest";
import { readAnswer } from "../lib/beliefs";
import { SarvamError, type Sarvam } from "../lib/sarvam";
import { toWav } from "../lib/wav";

const transcribe = vi.fn(), askJson = vi.fn(), yes = vi.fn();
const sarvam = { transcribe, askJson, yes } as unknown as Sarvam;
const audio = toWav(new Float32Array(16000));
const SAID = "The one with Suraj's head, because he remembers her.";
const BELIEF = "A person is their mind, not their body.";
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  transcribe.mockResolvedValue(SAID);
  askJson.mockResolvedValue({ english: SAID, belief: BELIEF });
  yes.mockResolvedValue(0.9);
});

test("a spoken answer is translated, then read", async () => {
  expect(await readAnswer(sarvam, "heads", { audio })).toEqual({ ok: true, belief: BELIEF, english: SAID });
  expect(transcribe).toHaveBeenCalledWith(audio, "translate");
  expect(askJson.mock.calls[0][1]).toContain(SAID);
  expect(yes.mock.calls[0][0]).toMatchObject({ answer: SAID });
});
test("a typed answer isn't transcribed", async () => {
  expect((await readAnswer(sarvam, "suitors", { text: "कोई नहीं, प्रेम इनाम नहीं है" })).ok).toBe(true);
  expect(transcribe).not.toHaveBeenCalled();
  expect(askJson.mock.calls[0][1]).toContain("प्रेम इनाम नहीं है");
});
test("each riddle comes with its own tale", async () => {
  await readAnswer(sarvam, "heads", { text: SAID });
  await readAnswer(sarvam, "suitors", { text: SAID });
  expect(yes.mock.calls[0][0].riddle).toContain("Which one is Meera's husband?");
  expect(yes.mock.calls[0][0].riddle).toContain("switched the heads");
  expect(yes.mock.calls[0][0].riddle).not.toContain("behind you"); // a trick, not part of the tale
  expect(yes.mock.calls[1][0].riddle).toContain("Who has earned Maya's hand?");
  expect(yes.mock.calls[1][0].riddle).toContain("carried her bones");
});
test("the second night's riddle comes with its tale, and its names stay out of beliefs", async () => {
  await readAnswer(sarvam, "promise", { text: SAID });
  expect(yes.mock.calls[0][0].riddle).toContain("Who gave up the most");
  expect(yes.mock.calls[0][0].riddle).toContain("did not take a single jewel");
  expect(yes.mock.calls[0][0].riddle).not.toContain("fallen asleep");
  askJson.mockResolvedValue({ english: SAID, belief: "Tara kept her word." });
  expect((await readAnswer(sarvam, "promise", { text: SAID })).belief).toBeNull();
});
test("Quick Play's riddles are the ones the player heard", async () => {
  await readAnswer(sarvam, "quickHeads", { text: SAID });
  await readAnswer(sarvam, "quickSuitors", { text: SAID });
  expect(yes.mock.calls[0][0].riddle).toContain("the one with his head, or the one with his body");
  expect(yes.mock.calls[1][0].riddle).toContain("one took her bones to the Ganga");
});
test("a defence is judged against the accusation", async () => {
  await readAnswer(sarvam, "defence", { text: SAID });
  expect(yes.mock.calls[0][0]).toEqual({ accusation: "But do you believe it yourself? Prove it, King!", reply: SAID });
});
test("a defence against his own attack is judged against that attack, not a saved line", async () => {
  await readAnswer(sarvam, "defence", { text: SAID, accusation: "First the body was nothing. Now ashes?" });
  expect(yes.mock.calls[0][0].accusation).toBe("First the body was nothing. Now ashes?");
  expect(askJson.mock.calls[0][1]).toContain("Now ashes?");
});
test("without a reason there's no belief, so he can't attack something they never said", async () => {
  yes.mockResolvedValue(0.1);
  expect(await readAnswer(sarvam, "heads", { audio })).toEqual({ ok: false, belief: null, english: SAID });
});
test("the example comes from another tale, because the model copied one from this tale into answers", async () => {
  await readAnswer(sarvam, "heads", { audio });
  expect(askJson.mock.calls[0][0]).not.toMatch(/suraj|chandan|meera|maya|head/i);
});
test("half sure is enough", async () => {
  yes.mockResolvedValueOnce(0.5).mockResolvedValueOnce(0.49);
  expect((await readAnswer(sarvam, "heads", { audio })).ok).toBe(true);
  expect((await readAnswer(sarvam, "heads", { audio })).ok).toBe(false);
});
test("silence and thinking noises aren't answers", async () => {
  for (const heard of ["", "  ", "Hmm.", "Um, uh"]) {
    transcribe.mockResolvedValue(heard);
    expect(await readAnswer(sarvam, "heads", { audio }), heard).toEqual({ ok: false, belief: null, english: "" });
  }
  expect(askJson).not.toHaveBeenCalled();
  expect(yes).not.toHaveBeenCalled();
});
test("our failures are never the player's fault", async () => {
  for (const broken of [transcribe, askJson, yes]) {
    broken.mockRejectedValueOnce(new SarvamError(500));
    expect(await readAnswer(sarvam, "heads", { audio })).toEqual({ ok: true, belief: null, english: "" });
  }
  askJson.mockRejectedValueOnce(new SyntaxError("half a reply"));
  expect((await readAnswer(sarvam, "heads", { audio })).ok).toBe(true);
});
test("long answers are cut at 300 characters", async () => {
  transcribe.mockResolvedValue("a".repeat(299) + "bc");
  await readAnswer(sarvam, "heads", { audio });
  expect(yes.mock.calls[0][0].answer).toBe("a".repeat(299) + "b");
});
test("beliefs never name anyone, because names confuse the contradiction check", async () => {
  for (const belief of ["Maya should choose for herself.", "The man with SURAJ'S head is the husband.", " ", "null"]) {
    askJson.mockResolvedValueOnce({ english: SAID, belief });
    expect((await readAnswer(sarvam, "heads", { audio })).belief, belief).toBeNull();
  }
});
