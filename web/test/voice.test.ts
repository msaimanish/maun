import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Voice } from "../components/Voice";

// A stand-in for the browser's sound: sources end by a clock that stands still while the sound is suspended.
const made: FakeContext[] = [];
class FakeNode {
  gain = { value: 1, setTargetAtTime() {}, cancelScheduledValues() {} };
  frequencyBinCount = 1024;
  connect<T>(to: T) { return to; }
}
class FakeBuffer {
  length: number; sampleRate: number; duration: number;
  constructor({ length, sampleRate }: { length: number; sampleRate: number }) {
    this.length = length; this.sampleRate = sampleRate; this.duration = length / sampleRate;
  }
  getChannelData() { return new Float32Array(this.length); }
  copyToChannel() {}
}
class FakeSource extends FakeNode {
  onended = () => {};
  left = 0;
  constructor(private at: FakeContext, { buffer }: { buffer: FakeBuffer }) { super(); this.left = buffer.duration; }
  start() { this.at.playing.add(this); }
  stop() { this.at.playing.delete(this); }
}
class FakeContext {
  sampleRate = 48000; currentTime = 0; state = "running"; destination = new FakeNode();
  playing = new Set<FakeSource>();
  constructor() { made.push(this); }
  async decodeAudioData() { return new FakeBuffer({ length: 48000, sampleRate: 48000 }); }
  createBuffer(_: number, length: number, sampleRate: number) { return new FakeBuffer({ length, sampleRate }); }
  async suspend() { this.state = "suspended"; }
  async resume() { this.state = "running"; }
  async close() { this.state = "closed"; }
}
/** Time passes, for the sound and for ordinary timers. */
async function wait(seconds: number) {
  const context = made.at(-1)!;
  for (let i = 0; i < seconds * 10; i++) {
    await vi.advanceTimersByTimeAsync(100);
    if (context.state !== "running") continue;
    for (const s of [...context.playing]) if ((s.left -= 0.1) <= 0) { context.playing.delete(s); s.onended(); }
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", FakeContext);
  vi.stubGlobal("AudioBuffer", FakeBuffer);
  vi.stubGlobal("AudioBufferSourceNode", FakeSource);
  for (const name of ["GainNode", "ConvolverNode", "AnalyserNode", "PannerNode", "BiquadFilterNode"]) vi.stubGlobal(name, FakeNode);
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test("a missing clip leaves the words up long enough to read, then goes on", async () => {
  const over = vi.fn();
  void new Voice("te").play("h1").then(over);
  await wait(1.4);
  expect(over).not.toHaveBeenCalled();
  await wait(10);
  expect(over).toHaveBeenCalled();
});
test("he waits while the settings are open, even when the clip is missing", async () => {
  const over = vi.fn();
  const voice = new Voice("te");
  void voice.play("h1").then(over);
  await wait(1);
  voice.pause();
  await wait(60);
  expect(over).not.toHaveBeenCalled();
  voice.resume();
  await wait(10);
  expect(over).toHaveBeenCalled();
});
test("a missing clip can be stopped at once, and was never his voice", async () => {
  const over = vi.fn();
  const voice = new Voice("te");
  void voice.play("h1").then(over);
  await wait(1);
  voice.stop();
  await wait(0.1);
  expect(over).toHaveBeenCalledOnce();
  expect(voice.recentLines(6)).toEqual([]);
});
test("a clip that never arrives doesn't stop the story", async () => {
  vi.spyOn(AbortSignal, "timeout").mockImplementation(ms => {
    const stop = new AbortController();
    setTimeout(() => stop.abort(), ms);
    return stop.signal;
  });
  vi.stubGlobal("fetch", (_: string, init?: RequestInit) => new Promise((_, no) => init?.signal?.addEventListener("abort", () => no(new Error("late")))));
  const over = vi.fn();
  void new Voice("hi").play("h1").then(over);
  await wait(30);
  expect(over).toHaveBeenCalled();
});
test("it says whether a clip was really heard", async () => {
  const missing = vi.fn(), there = vi.fn();
  void new Voice("te").play("word_1").then(missing);
  await wait(10);
  expect(missing).toHaveBeenCalledWith(false);
  vi.stubGlobal("fetch", async () => new Response("a clip"));
  void new Voice("hi").play("word_1").then(there);
  await wait(3);
  expect(there).toHaveBeenCalledWith(true);
});
