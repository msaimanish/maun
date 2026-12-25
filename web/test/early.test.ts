import { expect, test } from "vitest";
import { EarlyClips } from "../lib/early";
const RATE = 16000, FRAME = 512;
const seconds = (n: number) => Math.ceil((n * RATE) / FRAME);
const frame = (value: number) => new Float32Array(FRAME).fill(value);

test("nothing is sent while nobody is speaking", () => {
  const early = new EarlyClips();
  for (let i = 0; i < seconds(5); i++) expect(early.add(frame(0))).toBeNull();
});
test("a clip is ready soon after a voice starts, and includes the moment before it", () => {
  const early = new EarlyClips([0.6]);
  for (let i = 0; i < seconds(2); i++) early.add(frame(0.1));
  early.start();
  early.confirm();
  let clip: Float32Array | null = null, waited = 0;
  while (!clip) { clip = early.add(frame(0.5)); waited++; }
  expect((waited * FRAME) / RATE).toBeCloseTo(0.6, 1);
  expect(clip[0]).toBeCloseTo(0.1);
  expect(clip.at(-1)).toBeCloseTo(0.5);
  expect(clip.length / RATE).toBeCloseTo(0.9, 1);
});
test("a longer sentence gets one more, longer try, then no more", () => {
  const early = new EarlyClips([0.6, 1.5]);
  early.start();
  early.confirm();
  const clips = Array.from({ length: seconds(5) }, () => early.add(frame(0.5))).filter(c => c !== null);
  expect(clips.map(c => Math.round((c.length / RATE) * 10) / 10)).toEqual([0.6, 1.5]);
});
test("a voice that stops early sends nothing here", () => {
  const early = new EarlyClips([0.6]);
  early.start();
  early.confirm();
  for (let i = 0; i < seconds(0.4); i++) early.add(frame(0.5));
  early.stop();
  for (let i = 0; i < seconds(2); i++) expect(early.add(frame(0))).toBeNull();
});
test("a cough isn't sent, because it never becomes real speech", () => {
  const early = new EarlyClips([0.6]);
  early.start();
  for (let i = 0; i < seconds(1); i++) expect(early.add(frame(0.5))).toBeNull();
  early.confirm(); // real speech after all, so it goes at once
  expect(early.add(frame(0.5))).not.toBeNull();
});
