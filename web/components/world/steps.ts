import { between, glide, hump, limit, smooth, Spring } from "./motion";

export type Side = "L" | "R";
const SIDES = ["L", "R"] as const;
/**
 * A foot remembers where the body stood when it was put down, and stays there until its next step.
 * That is why feet never slide.
 */
export type Foot = {
  x: number; z: number; yaw: number;
  /** Metres off the ground, and how far the heel is up, in radians. Below 0, the toes are up. */
  up: number; roll: number;
  /** 0 when standing on it, 1 when it is folded behind a kneeling body. */
  tuck: number;
  /** How close to the middle it is: 1 is standing, lower is walking. */
  wide: number;
  /** 0 when it has just left the ground, 1 when it is on the ground. */
  step: number;
};
type From = Pick<Foot, "x" | "z" | "yaw" | "roll" | "tuck" | "wide">;
export type Goal = { x: number; z: number; face: number };
export type Gait = {
  /** The world moves him along by itself, as on the path. */
  tread: boolean;
  /** Too low to walk: kneeling or lying down. */
  stay: boolean;
  /** Falling, he can still twist round. */
  twist?: boolean;
  /** Feet that should be folded behind a kneeling body. */
  tuck: { L: boolean; R: boolean };
};

const PULL = 3.4, GRIP = 9, TURN = 5.2, TWIST = 0.62, TICK = 1 / 120;
/** A heavy tread, in time with the footsteps in the sound of the path. */
const TREAD = { long: 0.45, pause: 0.15 };

/** Moves someone about by taking steps. It knows nothing about bones. */
export class Walker {
  x = 0;
  z = 0;
  yaw = 0;
  vx = 0;
  vz = 0;
  readonly feet: Record<Side, Foot> = { L: foot(), R: foot() };
  /** Which way the body is about to face. The head looks there first. */
  heading = 0;
  /** Goes up each time a foot lands. */
  landed = 0;
  private from: Record<Side, From> = { L: { ...foot() }, R: { ...foot() } };
  private lands: Record<Side, Pick<Foot, "tuck" | "wide">> = { L: { tuck: 0, wide: 1 }, R: { tuck: 0, wide: 1 } };
  private long: Record<Side, number> = { L: 0.4, R: 0.4 };
  private high: Record<Side, number> = { L: 0, R: 0 };
  private spin = new Spring();
  private last: Side = "R";
  private rest = 9;
  private goal: Goal = { x: 0, z: 0, face: 0 };
  /** The top speed of this walk, and whether he turns to face the way he goes. */
  private top = 1;
  private strolls = false;

  /** `size` makes a child take smaller steps, and so does a `narrow` skirt. */
  constructor(private size = 1, private narrow = false) {}

  /** Puts him somewhere at once, standing still. */
  place(x: number, z: number, yaw: number, tuck = 0) {
    Object.assign(this, { x, z, yaw, vx: 0, vz: 0, rest: 9, heading: yaw, strolls: false });
    this.goal = { x, z, face: yaw };
    this.spin.set(yaw);
    for (const side of SIDES) Object.assign(this.feet[side], { x, z, yaw, up: 0, roll: 0, tuck, wide: 1, step: 1 });
  }

  get speed() {
    return Math.hypot(this.vx, this.vz);
  }
  /** How fast he turns, in radians a second. */
  get turning() {
    return this.spin.speed;
  }
  /** How far he still has to go. */
  get gap() {
    return Math.hypot(this.goal.x - this.x, this.goal.z - this.z);
  }

  /** Moves him along with the ground he stands on. */
  shift(x: number, z: number) {
    this.x += x;
    this.z += z;
    for (const side of SIDES) for (const f of [this.feet[side], this.from[side], this.aim[side]]) {
      f.x += x;
      f.z += z;
    }
  }

  update(dt: number, goal: Goal, gait: Gait) {
    if (goal.x !== this.goal.x || goal.z !== this.goal.z || goal.face !== this.goal.face) {
      const { goal: mine } = this, moved = goal.x !== mine.x || goal.z !== mine.z;
      mine.x = goal.x;
      mine.z = goal.z;
      mine.face = goal.face;
      if (moved && !gait.tread) {
        this.top = Math.min(1.55, 0.8 + this.gap * 0.32);
        this.strolls = this.gap > 0.8;
      }
    }
    // Always in very small steps of time, so he walks alike on a slow and a fast screen.
    const ticks = Math.max(1, Math.ceil(dt / TICK - 1e-6));
    if (gait.tread) {
      this.x += this.vx * dt;
      this.z += this.vz * dt;
    }
    for (let i = 0; i < ticks; i++) this.tick(dt / ticks, gait);
  }

  /** The way to the goal. On a longer walk everybody keeps a little to the right, so two who swap places pass each other. */
  private way() {
    const { goal } = this, x = goal.x - this.x, z = goal.z - this.z, gap = Math.hypot(x, z), aside = this.strolls ? KEEP * smooth(0.25, 1, gap) : 0, c = Math.cos(aside), s = Math.sin(aside);
    WAY.gap = gap;
    WAY.dx = x * c - z * s;
    WAY.dz = z * c + x * s;
    return WAY;
  }

  private tick(h: number, gait: Gait) {
    const { goal } = this, { dx, dz, gap } = this.way();
    if (!gait.tread) {
      // On a longer walk he turns first, and sets off as he comes round.
      const faces = this.strolls && gap > 0.5 ? 0.12 + 0.88 * smooth(-0.1, 0.85, (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / gap) : 1;
      const wanted = gait.stay || gap < 1e-4 ? 0 : Math.min(this.top * faces, gap * PULL) / gap, part = 1 - Math.exp(-GRIP * h);
      this.vx += (dx * wanted - this.vx) * part;
      this.vz += (dz * wanted - this.vz) * part;
      this.x += this.vx * h;
      this.z += this.vz * h;
    }
    this.heading = this.strolls && !gait.stay && gap > 0.5 ? Math.atan2(dx, dz) : goal.face;
    if (gait.stay && !gait.twist) this.heading = this.yaw;
    const { L, R } = this.feet;
    // The body turns only as far as the feet let it, so the legs never wind round each other.
    let turn = between(this.yaw, this.heading);
    if (!gait.stay) for (const f of [L, R]) if (f.step === 1) turn = turn > 0 ? Math.min(turn, Math.max(0, between(this.yaw, f.yaw + TWIST))) : Math.max(turn, Math.min(0, between(this.yaw, f.yaw - TWIST)));
    this.yaw = this.spin.to(this.yaw + turn, TURN, 1, h);

    const moving = gait.tread || (!gait.stay && gap > 0.12);
    if (L.step === 1 && R.step === 1) {
      this.rest += h;
      const side = this.choose(gait, moving);
      if (side) this.lift(side, gait, moving);
    }
    for (const side of SIDES) this.swing(side, h, gait, moving);
  }

  /** Where the body will be after some time, and which way it will face. */
  private ahead(seconds: number, gait: Gait) {
    const { dx, dz, gap } = this.way(), p = PLACE;
    if (gait.tread) {
      p.x = this.x + this.vx * seconds;
      p.z = this.z + this.vz * seconds;
    } else {
      const far = gait.stay || gap < 1e-4 ? 0 : Math.min(Math.min(this.top, this.speed + 4 * seconds) * seconds, gap * (1 - Math.exp(-PULL * seconds))) / gap;
      p.x = this.x + dx * far;
      p.z = this.z + dz * far;
    }
    const turn = between(this.yaw, this.heading), t = TURN * (seconds + 0.12);
    p.yaw = this.yaw + limit(turn * (1 - (1 + t) * Math.exp(-t)), 0.85);
    return p;
  }

  /** Which foot steps next, if either should. */
  private choose(gait: Gait, moving: boolean): Side | null {
    for (const side of SIDES) if (gait.tuck[side] !== this.feet[side].tuck > 0.5) return side;
    if (gait.stay || this.feet.L.tuck > 0.5) return null;
    const p = this.ahead(moving ? 0.3 : 0.6, gait), off = (f: Foot) => Math.hypot(p.x - f.x, p.z - f.z) + Math.abs(between(f.yaw, p.yaw)) * 0.2 + (moving ? 0 : Math.abs(1 - f.wide) * 0.12);
    const { L, R } = this.feet, l = off(L), r = off(R), next = this.last === "L" ? "R" : "L";
    if (moving) {
      if (this.rest < (gait.tread ? TREAD.pause : 0.03)) return null;
      // The first step is with the foot nearer the way he is going.
      if (this.rest > 0.3) return this.vx * Math.cos(this.yaw) - this.vz * Math.sin(this.yaw) > 0 ? "L" : "R";
      return off(this.feet[next]) > 0.03 ? next : null;
    }
    if (Math.max(l, r) < 0.035 || this.rest < 0.05) return null;
    // Turning, the foot on the inside opens first. Otherwise it is whichever is further from its place.
    const turn = between(this.yaw, this.heading);
    if (this.rest > 0.3 && Math.abs(turn) > 0.3) return turn > 0 ? "L" : "R";
    return Math.min(l, r) > 0.035 ? next : l > r ? "L" : "R";
  }

  private lift(side: Side, gait: Gait, moving: boolean) {
    const f = this.feet[side], { x, z, yaw, roll, tuck, wide } = f;
    Object.assign(this.from[side], { x, z, yaw, roll, tuck, wide });
    const tucks = gait.tuck[side] !== f.tuck > 0.5, brisk = Math.min(1, this.speed / 2);
    this.long[side] = tucks ? 0.5 : gait.tread ? TREAD.long : (moving ? 0.4 - 0.08 * brisk : 0.36) * (0.5 + 0.5 * this.size) * (this.narrow ? 0.84 : 1);
    this.high[side] = (tucks ? 0.05 : gait.tread ? 0.075 : moving ? 0.06 + 0.035 * brisk : 0.045) * this.size * (this.narrow ? 0.6 : 1);
    this.lands[side].tuck = gait.tuck[side] ? 1 : 0;
    this.lands[side].wide = gait.tread || (moving && this.gap > 0.4) ? 0.7 : 1;
    this.aim[side].set = false; // a cut can end a step halfway
    f.step = 0;
  }

  private swing(side: Side, h: number, gait: Gait, moving: boolean) {
    const f = this.feet[side], from = this.from[side];
    if (f.step === 1) {
      // The heel comes up as the body moves on ahead of the foot.
      const behind = (this.x - f.x) * Math.sin(this.yaw) + (this.z - f.z) * Math.cos(this.yaw);
      const heel = moving && !gait.stay ? limit(Math.max(0, behind - 0.1 * this.size) * 2.1, 0.7) : 0;
      f.roll += (heel - f.roll) * (1 - Math.exp(-(f.roll < 0 ? 16 : 22) * h));
      return;
    }
    const long = this.long[side];
    f.step = Math.min(1, f.step + h / long);
    const t = f.step, along = (glide(t) + smooth(0, 1, t)) / 2, pause = gait.tread ? TREAD.pause : 0.03;
    // It lands ahead of the body, which then passes over it.
    const p = this.ahead((1 - t) * long + (moving ? long / 2 + pause : 0.4), gait), { tuck, wide } = this.lands[side];
    const aim = this.aim[side];
    // A step can still change its mind, but not at once, and not near the end.
    const part = aim.set ? (t < 0.8 ? 1 - Math.exp(-11 * h) : 0) : 1;
    aim.x += (p.x - aim.x) * part;
    aim.z += (p.z - aim.z) * part;
    aim.yaw += between(aim.yaw, p.yaw) * part;
    aim.set = true;
    f.x = from.x + (aim.x - from.x) * along;
    f.z = from.z + (aim.z - from.z) * along;
    f.yaw = from.yaw + between(from.yaw, aim.yaw) * along;
    f.tuck = from.tuck + (tuck - from.tuck) * along;
    f.wide = from.wide + (wide - from.wide) * along;
    f.up = this.high[side] * hump(t ** 0.8);
    const stride = Math.min(1, Math.hypot(aim.x - from.x, aim.z - from.z) / 0.6) * (1 - f.tuck) * (this.narrow ? 0.65 : 1);
    f.roll = from.roll * (1 - glide(Math.min(1, t * 1.8))) + stride * (0.55 * hump(t * 1.7) - 0.24 * glide(Math.max(0, t * 2 - 1)));
    if (t === 1) {
      f.up = 0;
      this.last = side;
      this.rest = 0;
      this.landed++;
      aim.set = false;
    }
  }
  private aim: Record<Side, Place & { set: boolean }> = { L: { x: 0, z: 0, yaw: 0, set: false }, R: { x: 0, z: 0, yaw: 0, set: false } };
}
type Place = { x: number; z: number; yaw: number };
const KEEP = 0.36, WAY = { dx: 0, dz: 0, gap: 0 };
const PLACE: Place = { x: 0, z: 0, yaw: 0 }; // reused, so that walking makes no garbage
function foot(): Foot {
  return { x: 0, z: 0, yaw: 0, up: 0, roll: 0, tuck: 0, wide: 1, step: 1 };
}
