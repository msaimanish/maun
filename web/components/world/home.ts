// The home screen's camera, light and acting, as plain numbers. No 3D code here, so it can be tested on its own.
import type { HomeView } from "../../lib/home";
import { TREE } from "../../lib/staging";

type Point = [x: number, y: number, z: number];
/** What the camera looks at, from where (in degrees and metres), and where on the screen that spot sits, from 0 to 1. */
export type Shot = { look: Point; from: number; up: number; far: number; at: [across: number, down: number]; roll: number };
/** Every number here is 0 when he simply hangs and the night is calm, except where it says otherwise. */
export type Mood = {
  /** Curled up under the branch, like a bat. */ fold: number;
  /** Swung towards the player, in radians. */ swing: number;
  /** Clawed hands held out at the player. */ reach: number;
  /** His head turned too far on its side, in radians. */ tilt: number;
  /** 1 is a grin. */ smile: number;
  /** 1 is awake. */ eyes: number;
  /** The jaw drops, without a sound. */ gape: number;
  /** 0 is on the branch, 1 is against the lens. */ drop: number;
  /** The fire on him. 1 is normal. */ fire: number;
  /** The torches flare. 1 is normal. */ torches: number;
  /** The moon and the letters turn icy. */ cold: number;
  /** Red eyes among the trees. */ watchers: number;
  /** The rangoli has drawn itself. */ rangoli: number;
  /** 1 is a breeze. */ wind: number;
  /** Sparks blown across the picture. */ sparks: number;
  /** The giant word. 1 is all there. */ word: number;
};

export const ARRIVAL = 5;
/** The black is gone this long after the first tap. */
export const LIFTED = 1.5;
/** The screen is black this long after a night is chosen. */
export const LEFT = 1.1;
/** Coming back from a tale, he is already on his way down. */
export const SHORT = 2.7;

export const FOV = 32;
const rad = Math.PI / 180, lens = Math.tan((FOV / 2) * rad);
export const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n));
export const ease = (from: number, to: number, n: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Moves like a real thing: it speeds up, slows down and, if it's loose, swings past and comes back. */
export type Spring = { at: number; speed: number };
export function spring(s: Spring, to: number, pull: number, dt: number, rub = 1): number {
  s.speed += ((to - s.at) * pull * pull - 2 * rub * pull * s.speed) * dt;
  return (s.at += s.speed * dt);
}

const X = TREE[0] + 1.6; // straight below his branch
type Pair = [wide: Shot, tall: Shot];
const shot = (look: Point, from: number, up: number, far: number, at: [number, number], roll = 0): Shot => ({ look, from, up, far, at, roll });
/** One shot for a wide screen, with the menu on the left, and one for a phone, with the menu below. */
const SHOTS: Record<Exclude<HomeView, "gate" | "leaving">, Pair> = {
  menu: [shot([X, 2.12, -0.45], -15, -2, 4.5, [0.7, 0.47]), shot([X, 2.36, -0.45], -3, -2, 6.2, [0.5, 0.25])],
  begin: [shot([X, 1.9, 0.15], -4, -3, 1.75, [0.66, 0.47]), shot([X, 1.95, 0.15], 0, -3, 2.1, [0.5, 0.33])],
  quick: [shot([X, 2.08, -0.45], -7, -6, 3, [0.7, 0.49], 0.06), shot([X, 2.25, -0.45], 9, -5, 4.3, [0.5, 0.32], 0.06)],
  second: [shot([X, 2.12, -0.45], -24, 1, 5.6, [0.69, 0.47]), shot([X, 2.3, -0.45], -9, 0, 6.4, [0.5, 0.31])],
  chapters: [shot([X + 0.05, 0.75, 0.3], 4, 23, 3.7, [0.68, 0.43]), shot([X, 0.8, 0.4], 2, 27, 5.6, [0.5, 0.2])],
  settings: [shot([X + 0.2, 2.12, -0.4], -20, -4, 4, [0.7, 0.47]), shot([X + 0.95, 2.25, -0.4], 8, -3, 5, [0.5, 0.31])],
};
const LOOSE: Mood = { fold: 0, swing: 0, reach: 0, tilt: 0, smile: 0.35, eyes: 1, gape: 0, drop: 0, fire: 1, torches: 1, cold: 0, watchers: 0, rangoli: 0, wind: 1, sparks: 0.12, word: 1 };
const MOODS: Record<HomeView, Partial<Mood>> = {
  gate: { fold: 1, eyes: 0, word: 0 },
  menu: {},
  begin: { swing: 0.34, reach: 0.75, smile: 1, eyes: 1.7, fire: 1.1 },
  quick: { wind: 3.2, sparks: 1, eyes: 1.3, smile: 0.7, torches: 1.25 },
  second: { cold: 1, watchers: 1, fire: 0.22, torches: 0.2, eyes: 1.6, smile: 0.1, wind: 0.6, sparks: 0 },
  chapters: { rangoli: 1, fire: 0.7, smile: 0.2 },
  settings: { torches: 3, fire: 1.5, sparks: 0.4 },
  leaving: { eyes: 2.6, gape: 1, reach: 1, smile: 0.4, wind: 2 },
};

/** 0 on a wide screen and 1 on a phone held upright, with a smooth change between them. */
export const tallness = (aspect: number) => 1 - ease(0.75, 1.3, aspect);
function between(a: Shot, b: Shot, t: number): Shot {
  return {
    look: [0, 1, 2].map(i => mix(a.look[i], b.look[i], t)) as Point, from: mix(a.from, b.from, t), up: mix(a.up, b.up, t), far: mix(a.far, b.far, t),
    at: [mix(a.at[0], b.at[0], t), mix(a.at[1], b.at[1], t)], roll: mix(a.roll, b.roll, t),
  };
}

/** Where the camera belongs while this is showing. Leaving starts from wherever it is, so it looks at the menu's shot. */
export function shotFor(view: HomeView, aspect: number, calm: boolean): Shot {
  const [wide, tall] = SHOTS[calm || view === "gate" || view === "leaving" ? "menu" : view];
  return between(wide, tall, tallness(aspect));
}
/** What he and the night are doing. With the camera still, only the light answers. */
export function moodFor(view: HomeView, calm: boolean): Mood {
  const mood = { ...LOOSE, ...MOODS[view] };
  return calm ? { ...mood, fold: 0, swing: 0, reach: 0, tilt: 0, gape: 0, drop: 0, wind: 0.6, sparks: LOOSE.sparks } : mood;
}
export const eyeOf = ({ look: [x, y, z], from, up, far }: Shot): Point =>
  [x + Math.sin(from * rad) * Math.cos(up * rad) * far, y + Math.sin(up * rad) * far, z + Math.cos(from * rad) * Math.cos(up * rad) * far];

const THROUGH: Point[] = [[X - 2.6, 0.3, 9.6], [X - 1.9, 0.34, 7], [X - 1, 0.95, 4.8]];
const TOWARDS: Point[] = [[X + 2.5, 2.7, -9], [X + 2.2, 3.1, -7], [X + 0.4, 2.8, -2]];
/** The flight in: low through the grass, up past the roots, to where the menu's shot is. */
export function arrivalAt(seconds: number, aspect: number): { eye: Point; look: Point; at: [number, number] } {
  const rest = shotFor("menu", aspect, false), t = clamp(seconds / ARRIVAL), u = 1 - (1 - t) ** 2.1, back = rest.far - 3;
  const along = (path: Point[], end: Point, push: number) => {
    const p = [...path.map(([x, y, z]): Point => [x, y, z + push]), end], k = Math.min(2, Math.floor(u * 3)), f = u * 3 - k;
    const [a, b, c, d] = [p[k - 1] ?? p[0], p[k], p[k + 1], p[k + 2] ?? p[3]];
    return b.map((_, i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * f + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * f * f + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * f ** 3)) as Point;
  };
  const eye = along(THROUGH, eyeOf(rest), back);
  eye[1] = Math.max(0.28, eye[1]);
  return { eye, look: along(TOWARDS, rest.look, 0), at: [mix(0.5, rest.at[0], ease(0.3, 1, u)), mix(0.55, rest.at[1], ease(0.3, 1, u))] };
}
/** What changes during the flight in, second by second. */
export function arrivalMood(seconds: number): Pick<Mood, "fold" | "eyes" | "word" | "smile"> {
  return { fold: seconds < 2.7 ? 1 : 0, eyes: ease(3.7, 4.1, seconds) * (1 + 1.2 * (1 - ease(4.1, 5, seconds))), word: ease(2.4, 4.8, seconds), smile: ease(4.2, 5.6, seconds) * LOOSE.smile };
}
/** How black the screen is. */
export function blackAt(view: HomeView, since: number, from = 0): number {
  if (view === "gate") return 1;
  if (view === "leaving") return ease(0.76, LEFT - 0.06, since);
  return 1 - ease(from ? 0 : 0.15, from ? 1 : LIFTED, since);
}

/** The place and size of the word, so that at rest it fills the space the menu leaves. */
export const WORD_Z = -4.3, WORD_SHAPE = 1.72; // how much wider than tall
/** The right side of the trunk, which the letters must not go behind. */
export const TRUNK: Point = [TREE[0] + 0.42, 2, -1.7];
export function wordAt(aspect: number): { x: number; y: number; wide: number } {
  const rest = shotFor("menu", aspect, true), tall = tallness(aspect), eye = eyeOf(rest), a = rest.from * rad, u = rest.up * rad;
  // Follows a line from the camera through a spot on the screen, back to where the letters stand.
  const through = (across: number, down: number) => {
    const sx = (across - rest.at[0]) * 2 * lens * aspect, sy = -(down - rest.at[1]) * 2 * lens;
    const way: Point = [-Math.sin(a) * Math.cos(u) + sx * Math.cos(a) - sy * Math.sin(a) * Math.sin(u), -Math.sin(u) + sy * Math.cos(u), -Math.cos(a) * Math.cos(u) - sx * Math.sin(a) - sy * Math.cos(a) * Math.sin(u)];
    const far = (WORD_Z - eye[2]) / way[2];
    return { x: eye[0] + way[0] * far, y: eye[1] + way[1] * far, far };
  };
  const down = mix(0.43, 0.165, tall), trunk = eye[0] + ((TRUNK[0] - eye[0]) * (WORD_Z - eye[2])) / (TRUNK[2] - eye[2]);
  const left = Math.max(trunk, through(mix(0.4, 0.06, tall), down).x), right = through(mix(0.93, 0.94, tall), down), wide = Math.min(right.x - left, 2 * right.far * lens * mix(0.66, 0.78, tall) * WORD_SHAPE);
  return { x: (left + right.x) / 2, y: right.y, wide };
}

/** The camera never stands still. It takes 44 seconds to go round him and back, near and low and then far and high. */
export function glideAt(idle: number, tall = 0): Pick<Shot, "from" | "up" | "far"> {
  const t = (idle / 44) * Math.PI * 2, start = ease(0, 4, idle) * (1 - 0.8 * tall); // a phone has no room to spare
  return { from: -4.5 * Math.sin(t) * start, up: 2.6 * Math.sin(t * 2) * start, far: 1 - 0.07 * (1 - Math.cos(t * 2)) * start };
}

/** The line the King walks along, behind the tree and in front of the word. */
export const WALK = -3.35;
const PASS = 11.6, EVERY = 27, FIRST = 7, STEP = 1.02;
/** King Vikram, looking for the ghost with a torch. Where he is, and which way he goes, or nothing. */
export type Walker = { x: number; way: 1 | -1; /** How far across, from 0 to 1. */ part: number };
export function walkerAt(idle: number): Walker | null {
  const turn = Math.floor((idle - FIRST) / EVERY), since = idle - FIRST - turn * EVERY;
  if (turn < 0 || since > PASS) return null;
  const way = turn % 2 ? -1 : 1;
  return { x: X - 0.1 + way * (since - PASS / 2) * STEP, way, part: since / PASS };
}

export type Happening = "tilt" | "bat" | "gust" | "lightning" | "star";
const HAPPENINGS: Happening[] = ["star", "tilt", "bat", "gust", "lightning", "star", "tilt", "gust", "bat", "lightning"];
/** Something small happens every 7 to 11 seconds while the player only looks. */
export function happeningAt(idle: number): { what: Happening; since: number } | null {
  for (let i = 0, start = 5; start <= idle; start += 7 + ((i * 7) % 5), i++) if (idle - start < 5) return { what: HAPPENINGS[i % HAPPENINGS.length], since: idle - start };
  return null;
}
/** Far lightning: two soft pulses, never a strobe. */
export const lightningAt = (since: number) => 0.6 * Math.exp(-(((since - 0.12) / 0.07) ** 2)) + (since > 0.32 ? Math.exp(-(since - 0.32) * 3.4) * ease(0.32, 0.4, since) : 0);
/** His head goes over in three small jerks, stays, and slides back. */
export const tiltAt = (since: number) => 1.15 * (0.3 * ease(0, 0.14, since) + 0.32 * ease(0.5, 0.62, since) + 0.38 * ease(0.95, 1.05, since)) * (1 - ease(3, 4.4, since));

/** 1 while his eyes are shut. Now and then he blinks twice. */
export function blinkAt(time: number): number {
  const beat = Math.floor(time / 3.7), start = 0.5 + 2.2 * Math.abs(Math.sin(beat * 12.9)), t = time - beat * 3.7 - start, shut = (n: number) => Math.max(0, 1 - Math.abs(n - 0.09) / 0.09);
  return Math.max(shut(t), beat % 3 ? 0 : shut(t - 0.3));
}
/** A grin that comes slowly, stays too long, and goes. */
export const grinAt = (time: number) => {
  const t = time % 13;
  return 0.65 * ease(3, 6, t) * (1 - ease(9.5, 11.5, t));
};
/** Where he looks by himself, when there is no pointer to follow: often at the player, sometimes past them. */
export function glanceAt(time: number): [x: number, y: number] {
  const beat = Math.floor(time / 1.9), a = Math.sin(beat * 78.23) * 43758.5, b = Math.sin(beat * 39.42) * 24634.6, x = a - Math.floor(a), y = b - Math.floor(b);
  return beat % 2 ? [0.1 * (x - 0.5), 0.1 * (y - 0.5)] : [(x - 0.5) * 1.7, (y - 0.5) * 1.3];
}

const start = (at = 0): Spring => ({ at, speed: 0 });
const three = () => [start(), start(), start()];
const MOODY = Object.keys(LOOSE) as (keyof Mood)[];
/** How quickly each thing answers. The rest use 4. */
const PULL: Partial<Record<keyof Mood, number>> = { fold: 6.5, swing: 3.6, reach: 5, tilt: 22, eyes: 9, gape: 9, rangoli: 1.6, torches: 5, watchers: 3, word: 5, smile: 2.2, wind: 2.5 };
/** These overshoot. */
const RUB: Partial<Record<keyof Mood, number>> = { fold: 0.3, swing: 0.45, tilt: 0.6 };

export type Seen = { view: HomeView; aspect: number; calm: boolean; /** From -1 to 1, or nothing on a touch screen. */ pointer: [number, number] | null };

/** The home screen, moment by moment. Everything is on springs, so a change of mind never makes a jump. */
export class Home {
  readonly eye = three();
  readonly look = three();
  readonly at = [start(0.5), start(0.5)];
  readonly roll = start();
  readonly mood = Object.fromEntries(MOODY.map(key => [key, start(LOOSE[key])])) as Record<keyof Mood, Spring>;
  black = 1;
  lightning = 0;
  /** Seconds since a bat took off, or nothing. */
  bat: number | null = null;
  /** How far a shooting star has gone, from 0 to 1, or -1. */
  star = -1;
  /** The King, while he walks past. */
  walker: Walker | null = null;
  private view: HomeView = "gate";
  private since = 0;
  /** Seconds into the flight in. */
  private flown = ARRIVAL;
  private flownFrom = 0;
  private arriving = 0; // seconds since the black began to lift
  private hurry = 1;
  private idle = 0;
  private watched = 0; // since he arrived, whatever the player points at
  private pulled = 0; // the camera is loose just after a change, and firm once it settles

  /** Starts again from black. With no gate before it, the flight in is short. */
  enter(view: HomeView, seen: Omit<Seen, "view">) {
    this.view = view;
    this.since = this.arriving = this.idle = this.watched = 0;
    this.black = 1;
    this.lightning = 0;
    this.bat = null;
    this.star = -1;
    this.walker = null;
    this.hurry = 1;
    this.flown = this.flownFrom = seen.calm ? ARRIVAL : view === "gate" ? 0 : SHORT;
    const mood = seen.calm ? { ...moodFor(view, true), word: 0 } : { ...moodFor("gate", false) };
    for (const key of MOODY) this.mood[key] = start(mood[key]);
    const from = this.path(seen.aspect, seen.calm);
    [...this.eye, ...this.look, ...this.at].forEach((s, i) => Object.assign(s, start([...from.eye, ...from.look, ...from.at][i])));
    Object.assign(this.roll, start());
  }

  /** A second tap: the flight in finishes quickly. */
  skip() {
    if (this.arrives && this.since > 0.4) this.hurry = 4;
  }
  /** He looks straight at the player, not at the pointer. */
  get stares() {
    return this.view === "begin" || this.view === "leaving";
  }
  get arrives() {
    return this.view !== "gate" && this.view !== "leaving" && this.flown < ARRIVAL;
  }

  private path(aspect: number, calm: boolean) {
    if (!calm && this.flown < ARRIVAL) return arrivalAt(this.flown, aspect);
    const rest = shotFor(this.view, aspect, calm);
    if (this.view === "menu" && !calm) {
      const { from, up, far } = glideAt(this.idle, tallness(aspect));
      Object.assign(rest, { from: rest.from + from, up: rest.up + up, far: rest.far * far });
    }
    return { eye: eyeOf(rest), look: rest.look, at: rest.at };
  }

  step(dt: number, { view, aspect, calm, pointer }: Seen) {
    if (view !== this.view) {
      // Nothing comes straight back from the black: he drops in again.
      if (view === "gate" || this.view === "leaving") this.enter(view, { aspect, calm, pointer });
      if (this.view === "gate") this.arriving = 0;
      this.view = view;
      this.since = this.idle = this.pulled = 0;
    }
    this.since += dt;
    this.pulled = Math.min(1, this.pulled + dt / 1.2);
    if (view !== "gate") this.arriving += dt * this.hurry;
    const flying = this.arrives && !calm;
    if (flying) this.flown = Math.min(ARRIVAL, this.flown + dt * this.hurry);
    this.idle = view === "menu" && !flying ? this.idle + dt : 0;
    if (!flying && view !== "gate") this.watched += dt;

    const leaving = view === "leaving", mood = moodFor(view, calm);
    if (flying) Object.assign(mood, arrivalMood(this.flown));
    if (view === "menu" && !flying) mood.smile += grinAt(this.since);
    const now = calm || leaving ? null : happeningAt(this.idle);
    this.bat = now?.what === "bat" ? now.since : null;
    this.star = now?.what === "star" && now.since < 1.1 ? now.since / 1.1 : -1;
    this.lightning = now?.what === "lightning" ? lightningAt(now.since) : 0;
    this.walker = calm || leaving ? null : walkerAt(this.watched);
    if (this.walker && view === "menu") {
      // He holds out his hands as the King goes by, and grins once he has gone.
      const near = ease(0.25, 0.48, this.walker.part) * (1 - ease(0.62, 0.8, this.walker.part));
      Object.assign(mood, { reach: 0.8 * near, fold: 0, smile: mood.smile + 0.6 * ease(0.6, 0.8, this.walker.part), eyes: mood.eyes + 0.5 * near });
    }
    if (now?.what === "tilt") Object.assign(mood, { tilt: tiltAt(now.since), smile: 1 });
    if (now?.what === "gust") mood.wind += 2.6 * ease(0, 0.8, now.since) * (1 - ease(2.4, 4.6, now.since));
    if (leaving && !calm) {
      // He pulls himself up, and lets go.
      mood.fold = this.since < 0.22 ? 0.45 : 0;
      mood.drop = clamp((this.since - 0.22) / 0.62) ** 1.7;
    }
    for (const key of MOODY) spring(this.mood[key], mood[key], key === "word" && flying ? 12 : key === "drop" ? 30 : PULL[key] ?? 4, dt, RUB[key]);
    this.black = leaving ? Math.max(this.black, blackAt(view, this.since)) : blackAt(view, this.arriving, this.flownFrom);

    if (leaving) return this.film(this.eye.map(s => s.at) as Point, this.look.map(s => s.at) as Point, [mix(this.at[0].at, 0.5, 0.2), this.at[1].at], 0, 3, dt);
    const { eye, look, at } = this.path(aspect, calm), rest = shotFor(view, aspect, calm), near = calm || !pointer ? [0, 0] : pointer;
    // The camera leans with the pointer, so near and far things slide past each other.
    const lean = (flying ? 0.3 : 1) * rest.far * 0.075, pull = flying ? 7 : calm ? 9 : view === "quick" ? mix(2.6, 4.6, this.pulled) : mix(1.7, 3.6, this.pulled);
    const shake = view === "quick" && !calm ? 0.02 : 0, drift = calm ? 0 : 0.03, t = this.since;
    this.film(
      [eye[0] + near[0] * lean + Math.sin(t * 0.31) * drift + Math.sin(t * 7.3) * shake, eye[1] - near[1] * lean * 0.5 + Math.sin(t * 0.43) * drift * 0.6 + Math.sin(t * 9.1) * shake, eye[2]],
      look, at, rest.roll + (calm ? 0 : near[0] * 0.006), pull, dt);
  }

  private film(eye: Point, look: Point, at: [number, number], roll: number, pull: number, dt: number) {
    this.eye.forEach((s, i) => spring(s, eye[i], pull, dt));
    this.look.forEach((s, i) => spring(s, look[i], pull, dt));
    this.at.forEach((s, i) => spring(s, at[i], pull, dt));
    spring(this.roll, roll, pull, dt);
  }
}
