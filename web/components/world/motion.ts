// How things move when they have weight. No 3D code here, so it can be tested on its own.

/** Slow at both ends, from 0 to 1, as x goes between two numbers. */
export const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** The same, but it also starts and stops without a jolt. Feet move like this. */
export const glide = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** Up and down again, from 0 to 1 to 0. */
export const hump = (t: number) => (t <= 0 || t >= 1 ? 0 : Math.sin(t * Math.PI) ** 2);
/** The shortest way round from one angle to another. */
export const between = (from: number, to: number) => {
  const gap = (to - from) % (Math.PI * 2);
  return gap > Math.PI ? gap - Math.PI * 2 : gap < -Math.PI ? gap + Math.PI * 2 : gap;
};
export const limit = (x: number, most: number) => Math.max(-most, Math.min(most, x));

/**
 * How something with weight is pulled towards a goal during one frame. It is worked out exactly, so things move the same
 * at any frame rate. `quick` is how hard it is pulled. `firm` is 1 for no overshoot, and lower for more swing.
 */
export class Pull {
  private a = 0;
  private b = 0;
  private c = 0;
  private d = 0;

  set(quick: number, firm: number, dt: number): this {
    const slow = firm * quick, fade = Math.exp(-slow * dt), turn = firm < 1 ? quick * Math.sqrt(1 - firm * firm) : 0;
    const cos = turn ? Math.cos(turn * dt) : 1, sin = turn ? Math.sin(turn * dt) / turn : dt;
    this.a = fade * (cos + slow * sin);
    this.b = fade * sin;
    this.c = -fade * quick * quick * sin;
    this.d = fade * (cos - slow * sin);
    return this;
  }

  /** Moves a spring for this frame. */
  move(spring: Spring, goal: number): number {
    const off = spring.at - goal, { speed } = spring;
    spring.at = goal + off * this.a + speed * this.b;
    spring.speed = off * this.c + speed * this.d;
    return spring.at;
  }
}
const ONE = new Pull();

/** A number that keeps its speed when its goal changes, so nothing ever jerks. */
export class Spring {
  speed = 0;
  constructor(public at = 0) {}

  to(goal: number, quick: number, firm: number, dt: number): number {
    return ONE.set(quick, firm, dt).move(this, goal);
  }

  set(at: number) {
    this.at = at;
    this.speed = 0;
  }
}

/** Things that happen now and then, never at a steady beat. */
export class Sometimes {
  private next: number;
  constructor(private random: () => number, private least: number, private most: number) {
    this.next = random() * most;
  }

  /** True once each time it is due. */
  due(time: number): boolean {
    if (time < this.next) return false;
    this.next = time + this.least + this.random() * (this.most - this.least);
    return true;
  }
}

/** A slow wander between -1 and 1 that doesn't seem to repeat. */
export const drift = (time: number, seed: number) =>
  0.5 * Math.sin(time * 0.61 + seed * 7.1) + 0.3 * Math.sin(time * 1.07 + seed * 3.7) + 0.2 * Math.sin(time * 1.93 + seed * 11.3);

/** A fall, from standing at 0 to lying on the back at 1. The knees give way, the hips land, and then the back. */
export const FALL = {
  seconds: 1.05,
  /** How far down the hips are. */
  hips: (u: number) => Math.min(1, u / 0.6) ** 2.1,
  /** How far back the body has gone. It folds forwards a little first. */
  back: (u: number) => Math.max(0, Math.min(1, (u - 0.22) / 0.62)) ** 1.7,
  fold: (u: number) => hump(u / 0.55),
  /** The feet slide out once there is no weight on them. */
  feet: (u: number) => smooth(0.3, 0.86, u),
};
