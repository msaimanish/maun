import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { listenFor, readAnswer } from "../components/Mic";

/** A server that never answers. It gives up only when the caller does. */
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(AbortSignal, "timeout").mockImplementation(ms => {
    const stop = new AbortController();
    setTimeout(() => stop.abort(new DOMException("late", "TimeoutError")), ms);
    return stop.signal;
  });
  vi.stubGlobal("fetch", (_: string, init: RequestInit) => new Promise((_, no) => init.signal?.addEventListener("abort", () => no(init.signal!.reason))));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test("an answer nobody judges is accepted in the end, so the player is never stuck", async () => {
  const done = vi.fn();
  void readAnswer("because", "heads", "p").then(done);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(done).toHaveBeenCalledWith({ ok: true, belief: null, english: "" });
});
test("a voice nobody checks counts as silence in the end", async () => {
  const done = vi.fn();
  void listenFor(new Float32Array(160), [], "p").then(done);
  await vi.advanceTimersByTimeAsync(15_000);
  expect(done).toHaveBeenCalledWith({ spoke: false, text: "", failed: true });
});
