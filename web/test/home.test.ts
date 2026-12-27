import { describe, expect, it } from "vitest";
import type { HomeView } from "../lib/home";
import { ARRIVAL, arrivalAt, blackAt, blinkAt, eyeOf, FOV, glideAt, happeningAt, Home, LEFT, LIFTED, shotFor, tallness, TRUNK, WALK, walkerAt, WORD_SHAPE, WORD_Z, wordAt, type Seen, type Shot } from "../components/world/home";

const VIEWS: HomeView[] = ["menu", "begin", "quick", "second", "chapters", "settings"];
const SCREENS = { laptop: 1280 / 720, wide: 21 / 9, tablet: 4 / 3, phone: 375 / 812 };
const seen = (view: HomeView, more: Partial<Seen> = {}): Seen => ({ view, aspect: SCREENS.laptop, calm: false, pointer: [0, 0], ...more });
const run = (home: Home, seconds: number, now: Seen, each?: () => void) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    home.step(1 / 60, now);
    each?.();
  }
};
const at = (home: Home) => [...home.eye, ...home.look, ...home.at].map(s => s.at);
const rested = (more: Partial<Seen> = {}) => {
  const home = new Home();
  home.enter("gate", seen("gate", more));
  run(home, 9, seen("menu", more));
  return home;
};
/** Where a point in the world lands on the screen, from 0 to 1. */
function onScreen(shot: Shot, aspect: number, [x, y, z]: number[]) {
  const a = (shot.from * Math.PI) / 180, u = (shot.up * Math.PI) / 180, eye = eyeOf(shot), d = [x - eye[0], y - eye[1], z - eye[2]], half = Math.tan((FOV * Math.PI) / 360);
  const depth = -(d[0] * Math.sin(a) * Math.cos(u) + d[1] * Math.sin(u) + d[2] * Math.cos(a) * Math.cos(u));
  const across = d[0] * Math.cos(a) - d[2] * Math.sin(a), up = -d[0] * Math.sin(a) * Math.sin(u) + d[1] * Math.cos(u) - d[2] * Math.cos(a) * Math.sin(u);
  return [shot.at[0] + across / depth / half / aspect / 2, shot.at[1] - up / depth / half / 2];
}

describe("the home screen's camera", () => {
  it("keeps the word on the screen and clear of the menu, whatever the shape", () => {
    for (const [name, aspect] of Object.entries(SCREENS)) {
      const { x, y, wide } = wordAt(aspect), high = wide / WORD_SHAPE, rest = shotFor("menu", aspect, false);
      const [left, top] = onScreen(rest, aspect, [x - wide / 2, y + high / 2, WORD_Z]), [right, bottom] = onScreen(rest, aspect, [x + wide / 2, y - high / 2, WORD_Z]);
      expect(left, name).toBeGreaterThan(aspect > 1 ? 0.32 : 0.02);
      expect(right, name).toBeLessThan(1);
      expect(left, name).toBeGreaterThan(onScreen(rest, aspect, TRUNK)[0]); // not behind his tree
      expect(right - left, name).toBeGreaterThan(0.42); // and still giant
      expect(top, name).toBeGreaterThan(0);
      expect(bottom, name).toBeLessThan(aspect > 1 ? 1 : 0.55);
    }
  });

  it("flies in low and ends exactly where the menu rests", () => {
    for (const aspect of Object.values(SCREENS)) {
      expect(arrivalAt(0, aspect).eye[1]).toBeLessThan(0.5);
      const end = arrivalAt(ARRIVAL, aspect), rest = eyeOf(shotFor("menu", aspect, false));
      end.eye.forEach((n, i) => expect(n).toBeCloseTo(rest[i], 5));
    }
  });

  it("moves for every choice, and comes back", () => {
    const home = rested(), rest = at(home);
    for (const view of VIEWS.slice(1)) {
      run(home, 4, seen(view));
      expect(Math.hypot(...at(home).map((n, i) => n - rest[i])), view).toBeGreaterThan(0.3);
    }
    run(home, 3, seen("menu"));
    at(home).forEach((n, i) => expect(Math.abs(n - rest[i])).toBeLessThan(0.35)); // it is gliding again
  });

  it("never jumps, however fast the player changes their mind", () => {
    const home = rested();
    let was = at(home), fastest = 0;
    for (let i = 0; i < 80; i++) run(home, 0.1, seen(VIEWS[(i * 5) % 6], { pointer: [i % 2 ? 1 : -1, i % 3 ? 1 : -1] }), () => {
      const now = at(home);
      fastest = Math.max(fastest, ...now.map((n, k) => Math.abs(n - was[k])));
      was = now;
    });
    expect(fastest).toBeLessThan(0.12); // metres in one frame
  });

  it("stays put when the player asked for a still camera", () => {
    const home = rested({ calm: true }), rest = at(home);
    for (const view of VIEWS) run(home, 2, seen(view, { calm: true, pointer: [1, 1] }), () => at(home).forEach((n, i) => expect(n).toBeCloseTo(rest[i], 3)));
    expect(home.mood.swing.at).toBe(0);
  });
});

describe("the home screen's black", () => {
  it("covers the gate, lifts on arrival, and closes on leaving", () => {
    const home = new Home();
    home.enter("gate", seen("gate"));
    run(home, 3, seen("gate"));
    expect(home.black).toBe(1);
    run(home, LIFTED + 0.1, seen("menu"));
    expect(home.black).toBe(0);
    run(home, 5, seen("begin"));
    run(home, LEFT, seen("leaving"));
    expect(home.black).toBe(1);
  });

  it("lifts at once when the player comes back from a tale", () => {
    const home = new Home();
    home.enter("menu", seen("menu"));
    expect(home.black).toBe(1);
    run(home, 1.1, seen("menu"));
    expect(home.black).toBe(0);
  });

  it("doesn't flicker if they leave before it has lifted", () => {
    const home = new Home();
    home.enter("gate", seen("gate"));
    run(home, 0.5, seen("menu"));
    let was = home.black;
    run(home, LEFT, seen("leaving"), () => {
      expect(home.black).toBeGreaterThanOrEqual(was);
      was = home.black;
    });
    expect(blackAt("leaving", 0)).toBe(0);
  });

  it("doesn't flash if the menu shows for a moment between leaving and the tale", () => {
    const home = new Home();
    home.enter("gate", seen("gate"));
    run(home, 7, seen("menu"));
    run(home, LEFT, seen("leaving"));
    run(home, 0.05, seen("begin"), () => expect(home.black).toBeGreaterThan(0.95));
  });

  it("can be hurried by a second tap", () => {
    const slow = new Home(), quick = new Home();
    for (const home of [slow, quick]) {
      home.enter("gate", seen("gate"));
      run(home, 0.6, seen("menu"));
    }
    quick.skip();
    run(slow, 1.3, seen("menu"));
    run(quick, 1.3, seen("menu"));
    expect(slow.arrives).toBe(true);
    expect(quick.arrives).toBe(false);
  });
});

describe("while nobody touches anything", () => {
  it("the camera glides slowly round him and the word stays on the screen", () => {
    expect(Object.values(glideAt(0)).map(Math.abs)).toEqual([0, 0, 1]);
    let was = glideAt(0), widest = 0;
    for (let t = 0; t < 120; t += 0.1) {
      const now = glideAt(t);
      expect(Math.abs(now.from - was.from)).toBeLessThan(0.25); // degrees in a tenth of a second
      widest = Math.max(widest, Math.abs(now.from));
      was = now;
      for (const [name, aspect] of Object.entries(SCREENS)) {
        const { x, y, wide } = wordAt(aspect), rest = shotFor("menu", aspect, false), glide = glideAt(t, tallness(aspect));
        const shot = { ...rest, from: rest.from + glide.from, up: rest.up + glide.up, far: rest.far * glide.far };
        expect(onScreen(shot, aspect, [x + wide / 2, y, WORD_Z])[0], name).toBeLessThan(1.01);
        expect(onScreen(shot, aspect, [x - wide / 2, y, WORD_Z])[0], name).toBeGreaterThan(aspect > 1 ? 0.2 : 0);
      }
    }
    expect(widest).toBeGreaterThan(4);
  });

  it("the King walks past with his torch, between the word and the tree, one way and then the other", () => {
    const ways: number[] = [];
    for (let t = 0, was = false; t < 130; t += 0.1) {
      const now = walkerAt(t);
      if (now && !was) {
        ways.push(now.way);
        expect(onScreen(shotFor("menu", SCREENS.laptop, false), SCREENS.laptop, [now.x, 1, WALK])[0] * now.way).toBeLessThan(now.way > 0 ? -0.02 : -1.02); // he starts out of sight
      }
      was = now !== null;
    }
    expect(ways.length).toBeGreaterThan(2);
    ways.slice(1).forEach((way, i) => expect(way).toBe(-ways[i]));
    expect(WALK).toBeGreaterThan(WORD_Z + 0.4);
    expect(WALK).toBeLessThan(TRUNK[2] - 0.8);
  });

  it("nobody walks past once a night is chosen, or with the camera still", () => {
    const home = rested();
    run(home, 8, seen("menu"));
    expect(home.walker).not.toBeNull();
    run(home, 0.1, seen("leaving"));
    expect(home.walker).toBeNull();
    const still = rested({ calm: true });
    run(still, 40, seen("menu", { calm: true }), () => expect(still.walker).toBeNull());
  });

  it("something small happens every 7 to 11 seconds", () => {
    const starts: number[] = [];
    for (let t = 0, was = false; t < 200; t += 0.05) {
      const now = happeningAt(t) !== null;
      if (now && !was) starts.push(t);
      was = now;
    }
    expect(starts[0]).toBeCloseTo(5, 0);
    starts.slice(1).forEach((t, i) => {
      expect(t - starts[i]).toBeGreaterThan(6.9);
      expect(t - starts[i]).toBeLessThan(11.1);
    });
  });

  it("he blinks, but not for long", () => {
    let shut = 0;
    for (let t = 0; t < 60; t += 0.02) shut += blinkAt(t) > 0.5 ? 0.02 : 0;
    expect(shut).toBeGreaterThan(0.5);
    expect(shut).toBeLessThan(4);
  });
});
