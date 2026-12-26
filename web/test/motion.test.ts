import { describe, expect, it } from "vitest";
import { between, FALL, glide, hump, Sometimes, Spring } from "../components/world/motion";
import { Walker, type Gait, type Goal } from "../components/world/steps";

const FREE: Gait = { tread: false, stay: false, tuck: { L: false, R: false } };
/** Plays a walk and hands over every frame. */
function play(walker: Walker, goal: Goal, seconds: number, gait: Gait, fps = 60, each: () => void = () => {}) {
  for (let i = 0; i < seconds * fps; i++) {
    walker.update(1 / fps, goal, gait);
    each();
  }
}

describe("a spring", () => {
  it("ends where it should, at any frame rate", () => {
    for (const firm of [1, 0.6]) {
      const slow = new Spring(), fast = new Spring();
      for (let i = 0; i < 6; i++) slow.to(1, 6, firm, 0.05);
      for (let i = 0; i < 72; i++) fast.to(1, 6, firm, 0.3 / 72);
      expect(slow.at).toBeCloseTo(fast.at, 6);
      expect(slow.speed).toBeCloseTo(fast.speed, 6);
      expect(slow.to(1, 6, firm, 9)).toBeCloseTo(1, 6);
    }
  });
  it("starts gently, and only swings past when it's loose", () => {
    const most = (firm: number) => {
      const s = new Spring();
      let top = 0;
      for (let i = 0; i < 300; i++) top = Math.max(top, s.to(1, 8, firm, 1 / 60));
      return top;
    };
    expect(new Spring().to(1, 6, 1, 1 / 60)).toBeLessThan(0.006);
    expect(most(1)).toBeLessThanOrEqual(1);
    expect(most(0.6)).toBeGreaterThan(1.05);
  });
});

describe("easing", () => {
  it("begins and ends still", () => {
    for (const ease of [glide, FALL.feet]) {
      expect(ease(0)).toBe(0);
      expect(ease(1)).toBe(1);
    }
    expect(glide(0.01)).toBeLessThan(0.0001);
    expect([hump(0), hump(0.5), hump(1)]).toEqual([0, 1, 0]);
    expect(between(3, -3)).toBeCloseTo(Math.PI * 2 - 6);
  });
  it("lets the hips land before the back does", () => {
    expect(FALL.hips(0.6)).toBe(1);
    expect(FALL.back(0.6)).toBeLessThan(0.6);
    expect([FALL.hips(1), FALL.back(1), FALL.fold(1), FALL.feet(1)]).toEqual([1, 1, 0, 1]);
  });
  it("makes blinks and glances uneven", () => {
    let seed = 0.3;
    const often = new Sometimes(() => (seed = (seed * 7.13 + 0.17) % 1), 1, 4), when: number[] = [];
    for (let t = 0; t < 60; t += 1 / 60) if (often.due(t)) when.push(t);
    const gaps = when.slice(1).map((t, i) => t - when[i]);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(1);
  });
});

describe("walking", () => {
  it("never slides a foot that is on the ground, or lifts both", () => {
    for (const [x, z, face] of [[1.6, 0.4, 0.5], [0.3, 0, 0], [0, 0, Math.PI], [-3, -2, 1], [0, -0.4, 0]]) {
      const w = new Walker(), before = { L: { ...w.feet.L }, R: { ...w.feet.R } };
      play(w, { x, z, face }, 5, FREE, 60, () => {
        expect(w.feet.L.step < 1 && w.feet.R.step < 1).toBe(false);
        for (const side of ["L", "R"] as const) {
          const f = w.feet[side], b = before[side];
          if (f.step === 1 && b.step === 1) expect([f.x, f.z, f.yaw]).toEqual([b.x, b.z, b.yaw]);
          before[side] = { ...f };
        }
      });
      for (const f of [w.feet.L, w.feet.R]) {
        expect(Math.hypot(f.x - x, f.z - z), `${x} ${z}`).toBeLessThan(0.05);
        expect(Math.abs(between(f.yaw, face))).toBeLessThan(0.2);
        expect(f.wide).toBeGreaterThan(0.7);
      }
      expect(w.gap).toBeLessThan(0.01);
    }
  });
  it("turns on the spot by stepping", () => {
    const w = new Walker();
    play(w, { x: 0, z: 0, face: Math.PI }, 2.5, FREE);
    expect(w.landed).toBeGreaterThan(2);
    expect(w.landed).toBeLessThan(9);
  });
  it("keeps the feet under the body, so the legs never overstretch", () => {
    const w = new Walker();
    let far = 0;
    play(w, { x: 3.5, z: 0, face: 0 }, 4, FREE, 60, () => { for (const f of [w.feet.L, w.feet.R]) far = Math.max(far, Math.hypot(f.x - w.x, f.z - w.z)); });
    expect(far).toBeLessThan(0.6);
  });
  it("looks the same at 30 and at 120 frames a second", () => {
    const at = (fps: number) => {
      const w = new Walker();
      play(w, { x: 2, z: 1, face: 0 }, 0.9, FREE, fps);
      return w;
    };
    const slow = at(30), fast = at(120);
    expect(slow.x).toBeCloseTo(fast.x, 2);
    expect(slow.landed).toBe(fast.landed);
  });
  it("treads in time with the footsteps on the path", () => {
    const w = new Walker();
    w.place(0, 0, -Math.PI / 2);
    w.vx = -0.95;
    play(w, { x: 0, z: 0, face: -Math.PI / 2 }, 6, { ...FREE, tread: true });
    expect(w.landed).toBeGreaterThanOrEqual(9);
    expect(w.landed).toBeLessThanOrEqual(10);
    expect(w.x).toBeCloseTo(-5.7, 1);
  });
  it("stays put while kneeling, and folds one foot at a time", () => {
    const w = new Walker(), down: Gait = { tread: false, stay: true, tuck: { L: true, R: false } };
    play(w, { x: 1, z: 0, face: 0 }, 1, down);
    expect([w.feet.L.tuck, w.feet.R.tuck]).toEqual([1, 0]);
    down.tuck.R = true;
    play(w, { x: 1, z: 0, face: 0 }, 1, down);
    expect(w.feet.R.tuck).toBe(1);
    expect(w.x).toBe(0);
  });

  it("a step cut short by a new scene is forgotten", () => {
    const walker = new Walker(), gait = { tread: false, stay: false, tuck: { L: false, R: false } };
    walker.place(0, 0, 0);
    const half = () => Math.min(walker.feet.L.step, walker.feet.R.step);
    for (let i = 0; i < 60 && (half() > 0.6 || walker.landed < 2); i++) walker.update(1 / 60, { x: 3, z: 0, face: 0 }, gait);
    expect(half()).toBeLessThan(0.7);
    walker.place(20, 20, 0);
    let far = 0;
    for (let i = 0; i < 120; i++) {
      const { L, R } = walker.feet, was = [L.x, L.z, R.x, R.z];
      walker.update(1 / 60, { x: 21, z: 20, face: 0 }, gait);
      far = Math.max(far, Math.hypot(L.x - was[0], L.z - was[1]), Math.hypot(R.x - was[2], R.z - was[3]));
    }
    expect(far * 60).toBeLessThan(6);
  });

  it("two people who swap places walk round each other", () => {
    const a = new Walker(), b = new Walker();
    a.place(-1.5, 0, 0);
    b.place(1.5, 0, 0);
    let near = 9;
    for (let i = 0; i < 360; i++) {
      a.update(1 / 60, { x: 1.5, z: 0, face: 0 }, FREE);
      b.update(1 / 60, { x: -1.5, z: 0, face: 0 }, FREE);
      near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z));
    }
    expect(near).toBeGreaterThan(0.45);
    expect(Math.hypot(a.x - 1.5, a.z)).toBeLessThan(0.03);
  });
});
