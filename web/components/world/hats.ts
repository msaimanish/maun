import { MeshPhysicalMaterial, SphereGeometry, Vector3, type BufferGeometry, type Group } from "three";
import { girdle, lie, once } from "./cloth";
import type { People, Shape } from "./people";
import { dice, limb, mesh, v, wrap } from "./shape";
import { GOLD, group, joined } from "./stuff";
import { bumps, fabric, type Surfaces } from "./surfaces";

/** Hair stands this far off the skin at most. */
const HAIR = 0.0125, TURN = Math.PI * 2;

/**
 * Measures a head, so that a hat fits it. Returns the point `out` metres off the hair, in one direction and at one height.
 * `narrow` is how much the hat wants to close in, but it never closes in further than the head allows.
 */
export function fitted(people: People, shape: Shape, low: number) {
  const { eye, marks } = people.person(shape), base = eye[1] + low, top = marks.top[1], STEPS = 14;
  const rings = Array.from({ length: STEPS }, (_, i) => girdle(people, shape, base + ((top - base) * i) / (STEPS - 1), ["head"], 0.008));
  // Hats don't narrow downwards, so each height is at least as wide as every height above it.
  for (let i = STEPS - 2; i >= 0; i--) rings[i] = rings[i].map((r, k) => Math.max(r, rings[i + 1][k]));
  const middle = (() => {
    const [, front] = lie(rings[0], 0, 0), [, back] = lie(rings[0], Math.PI, 0);
    return (front + back) / 2;
  })();
  const at = (a: number, y: number, narrow: number, out: number): Vector3 => {
    const [x, z] = lie(rings[0], a, HAIR + out), up = Math.min(1, Math.max(0, (y - base) / (top - base))) * (STEPS - 1), i = Math.floor(up), t = up - i;
    const need = (k: number) => Math.hypot(...((p: [number, number]) => [p[0], p[1] - middle] as const)(lie(rings[k], a, HAIR + 0.004)));
    const full = Math.hypot(x, z - middle), least = y > top + HAIR + 0.004 ? 0 : (need(i) * (1 - t) + need(Math.min(STEPS - 1, i + 1)) * t) / full, s = Math.max(narrow, least);
    return v(x * s, y, middle + (z - middle) * s);
  };
  return { at, base, top, middle };
}

/** How wide a hat is at each height, joined up smoothly. */
const outline = (steps: [up: number, wide: number][]) => (up: number) => {
  const i = Math.max(1, steps.findIndex(([y]) => y >= up)), [y0, w0] = steps[i - 1], [y1, w1] = steps[i] ?? steps[steps.length - 1];
  const t = Math.min(1, Math.max(0, (up - y0) / (y1 - y0 || 1)));
  return w0 + (w1 - w0) * t * t * (3 - 2 * t);
};

/** A mukut. The band sits on the hairline all the way round. */
export function crown(people: People, shape: Shape): Group {
  const LOW = 0.05, { at, base, top } = fitted(people, shape, LOW), rise = top - base, tall = rise + 0.105;
  const wide = outline([[0, 1], [0.03, 1.03], [rise * 0.75, 0.93], [rise + 0.02, 0.6], [rise + 0.034, 0.36], [rise + 0.05, 0.3], [rise + 0.062, 0.2], [tall, 0.004]]);
  // It dips a little at the back, as a heavy crown does.
  const tilt = (a: number) => -0.008 * (1 - Math.cos(a));
  const on = (a: number, up: number, out = 0.004) => at(a, base + up, wide(up), out).add(v(0, tilt(a), 0));
  const ring = (up: number, thick: number, out: number) => limb(Array.from({ length: 49 }, (_, i) => on((i / 48) * TURN, up, out)), () => thick, { sides: 8, rings: 96 });
  const gold = once(`crown gold ${shape}`, () => {
    const all: BufferGeometry[] = [wrap(64, 46, (across, up) => {
      const p = on(across * TURN, up * tall);
      return [p.x, p.y, p.z, across * 4, up];
    }), ring(0.001, 0.0046, 0.006), ring(0.0275, 0.0046, 0.006)];
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.31, high = 1 - Math.abs(i) * 0.1, p = on(a, 0.03, 0.007);
      all.push(new SphereGeometry(0.0245, 16, 12).scale(0.62, 1.55 * high, 0.2).rotateY(a).translate(p.x, p.y + 0.031 * high, p.z));
    }
    return joined(all);
  });
  const stones = (pick: (i: number) => boolean, size: number) => Array.from({ length: 24 }, (_, i) => i).filter(pick).map(i => {
    const p = on((i / 24) * TURN, 0.0145, 0.006);
    return new SphereGeometry(size, 12, 8).translate(p.x, p.y, p.z);
  });
  const rubies = once(`crown rubies ${shape}`, () => joined([...stones(i => i % 3 === 0, 0.0078), ...[-4, -2, 0, 2, 4].map(i => {
    const p = on(i * 0.31, 0.03, 0.011);
    return new SphereGeometry(0.0062, 12, 8).translate(p.x, p.y + 0.034 * (1 - Math.abs(i) * 0.1), p.z);
  })]));
  const pearls = once(`crown pearls ${shape}`, () => joined(stones(i => i % 3 !== 0, 0.0048)));
  return group(
    mesh(gold, GOLD),
    mesh(rubies, new MeshPhysicalMaterial({ color: "#8f0a1c", roughness: 0.08, clearcoat: 1, emissive: "#2a0206" })),
    mesh(pearls, new MeshPhysicalMaterial({ color: "#efe6d4", roughness: 0.25, clearcoat: 0.8 })),
  );
}

/** One long cloth, wound round and round, with its end tucked in at the side. */
export function turban(people: People, shape: Shape, colour: string, s: Surfaces): Group {
  const cloth = fabric(s, colour, { normalMap: bumps(s.weave, 18, 3) });
  const wound = once(`turban ${shape}`, () => {
    const { at, base, top } = fitted(people, shape, 0.046), rise = top - base, roll = dice(4), WINDS = 12;
    const wide = outline([[0, 1], [rise * 0.6, 0.98], [rise + 0.012, 0.74], [rise + 0.034, 0.3], [rise + 0.042, 0.03]]);
    const inner = wrap(48, 24, (across, up) => {
      const y = up * (rise + 0.042), p = at(across * TURN, base + y, wide(y), 0.004);
      return [p.x, p.y, p.z, across * 6, up * 2];
    });
    return joined([inner, ...Array.from({ length: WINDS }, (_, i) => {
      const t = i / (WINDS - 1), up = 0.006 + t * (rise + 0.012), tilt = (i % 2 ? 0.011 : -0.009) + roll() * 0.005;
      // A little more than once round, so the ends overlap.
      return limb(Array.from({ length: 38 }, (_, k) => {
        const a = (k / 34) * TURN + i, y = Math.max(0.002, up + Math.sin(a + i * 2) * tilt * Math.min(1, t * 4 + 0.15));
        return at(a, base + y, wide(y), 0.007 + 0.002 * Math.sin(a * 3 + i));
      }), u => (0.0148 + 0.0022 * Math.sin(u * 25 + i)) * (1 - t * 0.12), { sides: 9, rings: 44, gnarl: 0.1, tile: 0.09 });
    })]);
  });
  return group(mesh(wound, cloth));
}
