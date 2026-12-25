import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AnswerClip } from "../lib/answer";
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });
const said = (seconds: number, value = 0.5) => new Float32Array(seconds * 16000).fill(value);

test("a pause to think doesn't end the answer", () => {
  const done = vi.fn();
  const answer = new AnswerClip(done, 900);
  answer.voiceStarted();
  answer.voiceEnded(said(1));
  vi.advanceTimersByTime(700);
  answer.voiceStarted();
  vi.advanceTimersByTime(3000); // still talking
  expect(done).not.toHaveBeenCalled();
  answer.voiceEnded(said(2));
  vi.advanceTimersByTime(900);
  expect(done).toHaveBeenCalledOnce();
  expect(done.mock.calls[0][0].length).toBe(3 * 16000);
});
test("a cough on its own is not an answer", () => {
  const done = vi.fn();
  const answer = new AnswerClip(done, 900);
  answer.voiceStarted();
  answer.voiceEnded(null);
  vi.advanceTimersByTime(5000);
  expect(done).not.toHaveBeenCalled();
});
test("a cough after an answer doesn't lose it", () => {
  const done = vi.fn();
  const answer = new AnswerClip(done, 900);
  answer.voiceEnded(said(1));
  answer.voiceStarted();
  answer.voiceEnded(null);
  vi.advanceTimersByTime(900);
  expect(done).toHaveBeenCalledOnce();
});
test("long answers are cut at 28 seconds, and clearing forgets everything", () => {
  const done = vi.fn();
  const answer = new AnswerClip(done, 900);
  answer.voiceEnded(said(20));
  answer.voiceEnded(said(20));
  vi.advanceTimersByTime(900);
  expect(done.mock.calls[0][0].length).toBe(28 * 16000);
  answer.voiceEnded(said(1));
  answer.clear();
  vi.advanceTimersByTime(5000);
  expect(done).toHaveBeenCalledOnce();
});
test("Done ends the answer at once, even mid-sentence", () => {
  const done = vi.fn(), cut = vi.fn();
  const answer = new AnswerClip(done, 900, cut);
  answer.voiceStarted();
  answer.finishNow();
  expect(cut).toHaveBeenCalledOnce();
  expect(done).not.toHaveBeenCalled();
  answer.voiceEnded(said(2)); // the microphone hands over what it has
  expect(done.mock.calls[0][0].length).toBe(2 * 16000);
});
test("Done during a pause doesn't wait for the rest of it", () => {
  const done = vi.fn(), cut = vi.fn();
  const answer = new AnswerClip(done, 900, cut);
  answer.voiceStarted();
  answer.voiceEnded(said(1));
  answer.finishNow();
  expect(done).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(40_000);
  expect(done).toHaveBeenCalledOnce();
  expect(cut).not.toHaveBeenCalled();
});
test("Done with nothing said does nothing, and doesn't rush the next answer", () => {
  const done = vi.fn();
  const answer = new AnswerClip(done, 900);
  answer.finishNow();
  answer.voiceStarted();
  answer.voiceEnded(said(1));
  expect(done).not.toHaveBeenCalled();
  vi.advanceTimersByTime(900);
  expect(done).toHaveBeenCalledOnce();
});
test("someone who never stops talking is judged after 28 seconds", () => {
  const done = vi.fn();
  const answer: AnswerClip = new AnswerClip(done, 900, () => answer.voiceEnded(said(28)));
  answer.voiceStarted();
  vi.advanceTimersByTime(27_900);
  expect(done).not.toHaveBeenCalled();
  vi.advanceTimersByTime(100);
  expect(done).toHaveBeenCalledOnce();
});
