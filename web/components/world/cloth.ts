import { BufferAttribute, Color, Euler, type IUniform, Float32BufferAttribute, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, type BufferGeometry, type MeshStandardMaterialParameters, Vector2, type Vector3 } from "three";
import { CLOTH_HEIGHT } from "./paint";
import type { Part, People, Shape } from "./people";
import { limb, v, wrap } from "./shape";
import { bumps, type Surfaces } from "./surfaces";

const ease = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const hill = (x: number, wide: number) => Math.exp(-((x / wide) ** 2));
const ANGLES = 48;

const made = new Map<string, BufferGeometry>();
/** Each shape is cut once and shared. */
export function once(key: string, make: () => BufferGeometry): BufferGeometry {
  if (!made.has(key)) made.set(key, make());
  return made.get(key)!;
}

const points = new WeakMap<People, Map<Part, number[]>>();
/** Every point of one part, once each. */
function pointsOf(people: People, part: Part): number[] {
  const known = points.get(people) ?? new Map<Part, number[]>();
  points.set(people, known);
  if (!known.has(part)) known.set(part, [...new Set(people.index(part))]);
  return known.get(part)!;
}

/** How far the body reaches in every direction at one height. Cloth pulled round it would lie here. */
export function girdle(people: People, shape: Shape, y: number, parts: Part[] = ["torso", "legs"], band = 0.017): number[] {
  const at = people.at(shape), reach = new Array<number>(ANGLES).fill(0.03);
  for (const part of parts) for (const i of pointsOf(people, part)) {
    if (Math.abs(at[i * 3 + 1] - y) > band) continue;
    for (let k = 0; k < ANGLES; k++) {
      const a = (k / ANGLES) * Math.PI * 2;
      reach[k] = Math.max(reach[k], at[i * 3] * Math.sin(a) + at[i * 3 + 2] * Math.cos(a));
    }
  }
  return reach.map((r, k) => (r * 2 + reach[(k + 1) % ANGLES] + reach[(k + ANGLES - 1) % ANGLES]) / 4);
}
/** The point where the cloth touches, for one direction. */
export function lie(reach: number[], a: number, more: number): [x: number, z: number] {
  const get = (b: number) => {
    const k = (((b / (Math.PI * 2)) * ANGLES) % ANGLES + ANGLES) % ANGLES, i = Math.floor(k), t = k - i;
    return reach[i] * (1 - t) + reach[(i + 1) % ANGLES] * t;
  };
  const h = get(a) + more, side = (get(a + 0.13) - get(a - 0.13)) / 0.26;
  return [h * Math.sin(a) + side * Math.cos(a), h * Math.cos(a) - side * Math.sin(a)];
}

type Skirt = { kind: "sari" | "dhoti"; top: number; hem: number };
/** A sari's skirt or a dhoti. It hangs from the hips, and each half follows a leg. */
export function skirt(people: People, shape: Shape, { kind, top, hem }: Skirt): BufferGeometry {
  return once(`skirt ${shape} ${kind} ${top} ${hem}`, () => {
    const { joints } = people.person(shape), ROWS = 38, sari = kind === "sari", bare = Array.from({ length: ROWS }, (_, i) => {
      // The model has few points on its calves, so look further up and down for them.
      const y = hem + (top - hem) * (i / (ROWS - 1));
      return girdle(people, shape, y, undefined, !sari && y < joints.shinL[1] - 0.06 ? 0.045 : undefined);
    });
    const hipRow = Math.round(((joints.thighL[1] - 0.04 - hem) / (top - hem)) * (ROWS - 1)), hips = bare[hipRow];
    const g = wrap(84, ROWS, (across, up) => {
      const a = (across - 0.5) * Math.PI * 2, away = Math.abs(a), i = Math.round(up * (ROWS - 1)), low = Math.max(0, 1 - i / hipRow), y = hem + (top - hem) * up, loose = ease(0, 0.35, low);
      // Below the hips the cloth falls straight, unless a leg pushes it out.
      const falls = hips.map((h, k) => Math.max(bare[i][k], i > hipRow ? 0 : h * (sari ? 1 - 0.1 * Math.sin(Math.PI * Math.min(1, low * 1.1)) + 0.2 * low ** 3 : 1 - 0.1 * low)));
      // Near the hem of a dhoti the calves push out the sides, so there it lies smoothly round them.
      const calf = sari ? 0 : ease(0.45, 0.7, low), beside = calf * hill(away - Math.PI / 2, 0.75);
      if (calf) {
        let soft = falls.map((f, k) => Math.max(f, falls[(k + 1) % ANGLES], falls[(k + ANGLES - 1) % ANGLES]));
        for (let pass = 0; pass < 3; pass++) soft = soft.map((f, k) => (f * 2 + soft[(k + 1) % ANGLES] + soft[(k + ANGLES - 1) % ANGLES]) / 4);
        soft.forEach((f, k) => { falls[k] += (f - falls[k]) * calf; });
      }
      let out = 0.008 + 0.003 * ease(0.93, 0.97, up);
      if (sari) out += loose * (0.013 * Math.cos(a * 34) * hill(a, 0.42) + 0.016 * hill(a, 0.5) + 0.007 * Math.sin(a * 9 + y * 6) + 0.005 * Math.sin(a * 21 - y * 9));
      else out += loose * (0.012 * Math.sin(away * 15 + y * 15) + 0.009 * Math.sin(away * 8 - y * 12) + 0.012 * Math.cos(a * 36) * hill(a, 0.3) - 0.035 * hill(a, 0.24) * low - 0.04 * hill(away - Math.PI, 0.3) * low);
      out += 0.004 * Math.sin(a * 17 + 1) * hill(up - 0.9, 0.06); // gathered at the waist
      out += (0.013 + 0.004 * Math.sin(away * 13 + y * 9) - out) * beside;
      if (i === 0) out -= 0.022 - 0.014 * beside;
      const [x, z] = lie(falls, a, out);
      return [x, y + (i === 0 ? 0.012 : 0), z, across, (up * 0.87) / CLOTH_HEIGHT];
    });
    const at = g.attributes.position, bones: number[] = [], weights: number[] = [], bone = (name: string) => people.names.indexOf(name), knee = joints.shinL[1], hip = joints.thighL[1];
    for (let i = 0; i < at.count; i++) {
      const y = at.getY(i), left = ease(-0.085, 0.085, at.getX(i)), legs = ease(hip + 0.03, hip - 0.16, y), shin = ease(knee + 0.09, knee - 0.09, y);
      if (shin > 0) {
        bones.push(bone("thighL"), bone("thighR"), bone("shinL"), bone("shinR"));
        weights.push(left * (1 - shin), (1 - left) * (1 - shin), left * shin, (1 - left) * shin);
      } else {
        bones.push(bone("hips"), bone("thighL"), bone("thighR"), 0);
        weights.push(1 - legs, legs * left, legs * (1 - left), 0);
      }
    }
    g.setAttribute("skinIndex", new BufferAttribute(new Uint8Array(bones), 4));
    g.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
    return g;
  });
}

/**
 * The same skirt when he hangs by his feet. It drops from his waist towards his chest, so it has to go round his belly
 * and bend with his back, not with his legs. Gives how far each point moves, and the bones that carry it there.
 */
export function upended(people: People, shape: Shape, skirt: BufferGeometry, waist: number) {
  const at = skirt.attributes.position, body = people.at(shape), trunk = [...new Set(people.index("torso"))], rings = new Map<number, number[]>();
  const ring = (y: number) => {
    const row = Math.round(y / 0.02);
    if (!rings.has(row)) rings.set(row, girdle(people, shape, row * 0.02, ["torso"], 0.03));
    return rings.get(row)!;
  };
  const move = new Float32Array(at.count * 3), bones: number[] = [], weights: number[] = [], carry = ["hips", "spine", "chest", "thighL", "thighR"];
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i), drop = waist - at.getY(i), y = waist + drop * 0.9, a = Math.atan2(x, z);
    const [u, w] = lie(ring(y), a, 0.014 + drop * 0.07), wider = Math.hypot(u, w) > Math.hypot(x, z + drop * 0.1);
    move.set([wider ? u - x : 0, drop * 1.9, wider ? w - z : drop * 0.1], i * 3);
    let near = trunk[0], best = Infinity;
    for (const k of trunk) {
      const off = (body[k * 3] - u) ** 2 + (body[k * 3 + 1] - y) ** 2 + (body[k * 3 + 2] - w) ** 2;
      if (off < best) [near, best] = [k, off];
    }
    const held = carry.map(name => [people.names.indexOf(name), people.weightOn(near, name)] as const).sort((p, q) => q[1] - p[1]).slice(0, 4), all = held.reduce((sum, [, n]) => sum + n, 0) || 1;
    held.forEach(([bone, n]) => { bones.push(bone); weights.push(n / all); });
  }
  return { move: new BufferAttribute(move, 3), skinIndex: new BufferAttribute(new Uint8Array(bones), 4), skinWeight: new Float32BufferAttribute(weights, 4) };
}

/** How the legs turn when someone kneels, in radians. */
export const KNEEL = { thigh: -0.12, shin: 1.68, foot: 0.75, out: 0.08 };

/** The height of a cloth dropped over some points, each given as two places across and a height. It slopes away from them to the ground. */
function dropped(over: [a: number, b: number, high: number][], ground: number): (a: number, b: number) => number {
  const CELL = 0.0125, low = [0, 1].map(k => Math.min(...over.map(p => p[k])) - 0.2), size = [0, 1].map(k => Math.ceil((Math.max(...over.map(p => p[k])) + 0.2 - low[k]) / CELL) + 1), high = new Float32Array(size[0] * size[1]).fill(ground);
  for (const [a, b, top] of over) {
    const i = Math.round((a - low[0]) / CELL), k = Math.round((b - low[1]) / CELL);
    for (let u = -14; u <= 14; u++) for (let w = -14; w <= 14; w++) {
      const away = Math.hypot(u, w) * CELL, at = (i + u) * size[1] + k + w;
      high[at] = Math.max(high[at], top - Math.max(0, away - 0.02) * 1.1);
    }
  }
  return (a, b) => {
    const u = (a - low[0]) / CELL, w = (b - low[1]) / CELL, i = Math.floor(u), k = Math.floor(w), s = u - i, t = w - k;
    if (i < 0 || k < 0 || i >= size[0] - 1 || k >= size[1] - 1) return ground;
    const get = (x: number, y: number) => high[(i + x) * size[1] + k + y];
    return (get(0, 0) * (1 - s) + get(1, 0) * s) * (1 - t) + (get(0, 1) * (1 - s) + get(1, 1) * s) * t;
  };
}

/**
 * The same skirt with two more shapes. For kneeling, bones alone would fold it like a stiff pipe, so the cloth falls
 * to the knees, turns back along the ground, and lies over the calves. For lying down, it sinks between the legs.
 */
export function folding(people: People, shape: Shape, cut: Skirt): BufferGeometry {
  return once(`folding ${shape} ${cut.kind} ${cut.top} ${cut.hem}`, () => {
    const g = skirt(people, shape, cut).clone(), { joints } = people.person(shape), COLUMNS = 85, ROWS = g.attributes.position.count / COLUMNS, sari = cut.kind === "sari";
    // Where each bone takes the cloth when kneeling.
    const about = (at: number[], turn: Matrix4) => new Matrix4().makeTranslation(at[0], at[1], at[2]).multiply(turn).multiply(new Matrix4().makeTranslation(-at[0], -at[1], -at[2]));
    const still = new Matrix4(), bones: Matrix4[] = people.names.map(() => still), upright: Matrix4[] = people.names.map(() => still);
    for (const [side, way] of [["L", 1], ["R", -1]] as const) {
      const [thigh, shin, foot] = ["thigh", "shin", "foot"].map(name => people.names.indexOf(name + side));
      bones[thigh] = about(joints[`thigh${side}`], new Matrix4().makeRotationFromEuler(new Euler(KNEEL.thigh, 0, KNEEL.out * way)));
      bones[shin] = bones[thigh].clone().multiply(about(joints[`shin${side}`], new Matrix4().makeRotationX(KNEEL.shin)));
      bones[foot] = bones[shin].clone().multiply(about(joints[`foot${side}`], new Matrix4().makeRotationX(KNEEL.foot)));
      upright[thigh] = upright[shin] = bones[thigh];
    }
    const blend = (all: Matrix4[], each: Iterable<readonly [number, number]>) => {
      const m = new Matrix4(), e = m.elements.fill(0);
      for (const [bone, weight] of each) for (let k = 0; k < 16; k++) e[k] += all[bone].elements[k] * weight;
      return m;
    };
    const body = people.at(shape), legs = [...new Set(people.index("legs"))], ground = v(...joints.shinL).applyMatrix4(bones[people.names.indexOf("thighL")]).y - 0.055, spot = v(0, 0, 0);
    const over = dropped(legs.filter(i => body[i * 3 + 1] < joints.shinL[1] + 0.02).map(i => {
      spot.fromArray(body, i * 3).applyMatrix4(blend(bones, people.bonesOf(i).map(([bone, weight]) => [bone, weight / 255] as const)));
      return [spot.x, spot.z, spot.y + 0.012];
    }), ground + 0.006);
    // Lying down, the ground is behind him.
    const under = -0.115, ankle = joints.footL[1] + 0.045, across = dropped(legs.filter(i => body[i * 3 + 1] > ankle - 0.015).map(i => [body[i * 3], body[i * 3 + 1], body[i * 3 + 2] + 0.014]), under + 0.012);

    const at = g.attributes.position as BufferAttribute, home = at.clone(), skinIndex = g.attributes.skinIndex, skinWeight = g.attributes.skinWeight, p = v(0, 0, 0), bent: Matrix4[] = [];
    const share = (i: number) => [0, 1, 2, 3].map(c => [skinIndex.getComponent(i, c), skinWeight.getComponent(i, c)] as const);
    for (let k = 0; k < COLUMNS; k++) {
      const a = (k / (COLUMNS - 1) - 0.5) * Math.PI * 2, back = ease(1.1, 2, Math.abs(a)), round = 0.055 - 0.02 * back;
      const hang = Array.from({ length: ROWS }, (_, row) => p.clone().fromBufferAttribute(home, row * COLUMNS + k).applyMatrix4(blend(upright, share(row * COLUMNS + k))));
      const floor = (x: number, z: number) => ground + 0.004 + (over(x, z) - ground - 0.004) * back;
      // It starts to turn a little above whatever it will lie on.
      let turn = 0;
      while (turn < ROWS - 1 && hang[turn].y < floor(hang[turn].x, hang[turn].z) + round) turn++;
      const from = hang[turn], low = floor(from.x, from.z);
      for (let row = 0; row < ROWS; row++) {
        const i = row * COLUMNS + k, q = hang[row];
        if (row < turn) {
          const gone = from.y - q.y, bend = Math.min(Math.PI / 2, gone / round), along = Math.max(0, gone - (round * Math.PI) / 2), wide = 1 + 0.25 * Math.min(1, gone / 0.25) * (1 - back * 0.4);
          const x = from.x * wide, z = from.z - round * (1 - Math.cos(bend)) - along, gather = 0.006 * back * Math.sin(k * 0.9 + Math.sin(along * 14) * 1.2) * Math.min(1, along / 0.05);
          const y = Math.max(low + round * (1 - Math.sin(bend)) + (floor(x, z) - low) * Math.sin(bend), floor(x, z)) + gather + 0.006 * back;
          q.set(x + (sari ? 0.4 : 0.8) * gather, y, z);
        }
        bent[i] = blend(bones, share(i)).invert();
        at.setXYZ(i, q.x, q.y, q.z);
      }
    }
    const before = skirt(people, shape, cut).attributes.normal as BufferAttribute, n = v(0, 0, 0), flat = new Matrix4();
    /** The difference between the skirt as it hangs and as it is now, before the bones move it. */
    const change = (name: string, turn: (i: number) => Matrix4) => {
      g.computeVertexNormals();
      const facing = g.attributes.normal as BufferAttribute, moved = new Float32Array(at.count * 3), turned = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++) {
        const column = i % COLUMNS;
        n.fromBufferAttribute(facing, i);
        if (column === 0 || column === COLUMNS - 1) n.add(p.fromBufferAttribute(facing, column ? i - COLUMNS + 1 : i + COLUMNS - 1)).normalize();
        n.transformDirection(turn(i)).sub(p.fromBufferAttribute(before, i)).toArray(turned, i * 3);
        p.fromBufferAttribute(at, i).applyMatrix4(turn(i)).sub(n.fromBufferAttribute(home, i)).toArray(moved, i * 3);
      }
      return [moved, turned].map(all => Object.assign(new BufferAttribute(all, 3), { name }));
    };
    const kneel = change("kneel", i => bent[i]), top = joints.thighL[1] - 0.05;
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(home, i);
      if (cut.hem < ankle && p.y < 0.24) p.y = ankle + ((p.y - cut.hem) / (0.24 - cut.hem)) * (0.24 - ankle); // a long hem gathers above the feet
      const a = ((i % COLUMNS) / (COLUMNS - 1) - 0.5) * Math.PI * 2, front = 1 - ease(1.2, 1.8, Math.abs(a)), rest = under + 0.004 + (Math.min(p.z, across(p.x, p.y)) - under - 0.004) * front;
      at.setXYZ(i, p.x, p.y, p.z + (rest - p.z) * ease(0, 0.3, top - p.y));
    }
    const lie = change("lie", () => flat);
    at.copy(home);
    (g.attributes.normal as BufferAttribute).copy(before);
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [kneel[0], lie[0]];
    g.morphAttributes.normal = [kneel[1], lie[1]];
    return g;
  });
}

/** A cord or belt round the waist. */
export function belt(people: People, shape: Shape, y: number, thick: number): BufferGeometry {
  return once(`belt ${shape} ${y} ${thick}`, () => {
    const reach = girdle(people, shape, y), path = Array.from({ length: 41 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2, [x, z] = lie(reach, a, 0.0125);
      return v(x, y - 0.012 * hill((a + Math.PI) % (Math.PI * 2) - Math.PI, 0.7), z);
    });
    return limb(path, () => thick, { sides: 6, rings: 60, tile: 0.1 });
  });
}

/** How far a point is from the edge of a cloth over the left shoulder, seen from in front or behind. Below zero, the cloth covers it. */
export const beneath = (x: number, y: number, shoulder: number, { wide, slope }: { wide: number; slope: number }) =>
  Math.abs(x * Math.sin(slope) - (y - shoulder + 0.2) * Math.cos(slope) + 0.016) - wide / 2;

/** Cloth over the left shoulder and round to the right hip. Rays from inside the body find where it lies. */
export function sash(people: People, shape: Shape, { wide, off, folds = 0, slope = 0.92, from = -1.75, to = 4.6, low = -1 }: { wide: number; off: number; folds?: number; slope?: number; from?: number; to?: number; /** Where it is tucked in at the waist. */ low?: number }): BufferGeometry {
  return once(`sash ${shape} ${wide} ${off} ${folds} ${slope} ${from} ${to} ${low}`, () => {
    const { joints } = people.person(shape), shoulder = joints.upperL, LONG = 72, ACROSS = Math.max(2, Math.round(wide / 0.016));
    const middle = v(0, shoulder[1] - 0.2, shoulder[2]), up = v(Math.cos(slope), Math.sin(slope), 0), over = v(Math.sin(slope), -Math.cos(slope), 0);
    const beside = (i: number) => people.weightOn(i, "upperL", "upperR", "lowerL", "lowerR") < 0.75;
    const far: (number | null)[][] = [], near: number[][] = [], ways: Vector3[] = [];
    for (let i = 0; i < LONG; i++) {
      const t = from + ((to - from) * i) / (LONG - 1), way = v(0, 0, Math.cos(t)).addScaledVector(up, Math.sin(t));
      ways.push(way);
      far.push([]);
      near.push([]);
      for (let k = 0; k < ACROSS; k++) {
        const hit = people.touch(shape, ["torso", "arms"], middle.clone().addScaledVector(over, (k / (ACROSS - 1) - 0.5) * wide - 0.016), way, beside);
        far[i].push(hit && hit.far > 0.04 ? hit.far : null);
        near[i].push(hit && hit.far > 0.04 ? hit.near : -1); // a line can also meet the far side of the body
      }
    }
    // Where the arm leaves a hole in the body, the cloth carries on from the skin beside it.
    const fill = (i: number, k: number) => {
      for (let d = 0; d < LONG; d++) for (const [a, b] of [[i, k - d], [i - d, k], [i + d, k], [i, k + d]]) {
        const found = far[a]?.[b];
        if (found) return [found, near[a][b]];
      }
      return [0.15, 0];
    };
    let height = far.map((row, i) => row.map((r, k) => r ?? fill(i, k)[0]));
    const soften = () => height.map((row, i) => row.map((r, k) => (r * 2 + (height[i - 1]?.[k] ?? r) + (height[i + 1]?.[k] ?? r) + (row[k - 1] ?? r) + (row[k + 1] ?? r)) / 6));
    for (let pass = 0; pass < 3; pass++) height = soften();
    const skin = (height = height.map((row, i) => row.map((r, k) => Math.max(r, (far[i][k] ?? 0) - 0.004))));
    // Pulled tight, it skips the hollows.
    for (let pass = 0; pass < 5; pass++) height = height.map((row, i) => row.map((r, k) => {
      const get = (a: number, b: number) => height[Math.min(LONG - 1, Math.max(0, a))][Math.min(ACROSS - 1, Math.max(0, b))];
      return Math.max(skin[i][k], (get(i - 1, k) + get(i + 1, k) + get(i, k - 1) + get(i, k + 1) + r) / 5);
    }));
    for (let pass = 0; pass < 4; pass++) height = soften();
    const at: number[] = [], uv: number[] = [], edge: number[] = [], bones: number[] = [], weights: number[] = [], index: number[] = [];
    // It rests on the shoulder and stays there when the arm drops, or it would tear.
    const rest = new Map([["upperL", "collarL"], ["lowerL", "collarL"], ["upperR", "collarR"], ["lowerR", "collarR"]].map(([arm, collar]) => [people.names.indexOf(arm), people.names.indexOf(collar)]));
    for (let i = 0; i < LONG; i++) for (let k = 0; k < ACROSS; k++) {
      const s = k / (ACROSS - 1), fold = folds * Math.sin(s * 26 + Math.sin(i * 0.12) * 1.5), p = middle.clone().addScaledVector(over, (s - 0.5) * wide - 0.016).addScaledVector(ways[i], height[i][k] + off + fold);
      at.push(p.x, p.y, p.z);
      uv.push(s * wide * 4, (i / LONG) * 5);
      edge.push(Math.min(s * wide, (1 - s) * wide, p.y - low));
      for (const [bone, weight] of people.bonesOf(near[i][k] >= 0 ? near[i][k] : fill(i, k)[1])) {
        bones.push(rest.get(bone) ?? bone);
        weights.push(weight / 255);
      }
      if (i < LONG - 1 && k < ACROSS - 1) {
        const n = i * ACROSS + k;
        index.push(n, n + ACROSS, n + 1, n + 1, n + ACROSS, n + ACROSS + 1);
      }
    }
    const g = limb([v(0, 0, 0), v(0, 1, 0)], () => 0.01); // replaced below, but it has the right kind of parts
    g.setAttribute("position", new Float32BufferAttribute(at, 3));
    g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    g.setAttribute("edge", new Float32BufferAttribute(edge, 1));
    g.setAttribute("skinIndex", new BufferAttribute(new Uint8Array(bones), 4));
    g.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  });
}

export type Top = { /** How far down the body it goes. */ bottom: number; /** How far down the arm, where 1 is the elbow. */ sleeve: number; /** Size of the opening at the neck, and how far it dips in front. */ neck: number; dip: number; thick: number; /** A cloth lies over the left shoulder, so there is none of this under it to poke through. */ under?: { wide: number; slope: number } };
/** How far inside a blouse or shirt a point is, in metres. Below zero is bare skin. */
export function inside(people: People, shape: Shape, top: Top) {
  const { joints, marks } = people.person(shape), collar = marks.chin[1] - 0.035, throat = v(...joints.neck).add(v(0, -0.02, 0.01 + top.dip)), a = v(0, 0, 0), b = v(0, 0, 0), p = v(0, 0, 0);
  return (i: number) => {
    p.fromArray(people.at(shape), i * 3);
    const side = p.x > 0 ? "L" : "R", shoulder = a.set(...joints[`upper${side}`]), down = b.set(...joints[`lower${side}`]).sub(shoulder), long = down.length();
    const along = people.weightOn(i, `upper${side}`, `lower${side}`, `hand${side}`) > 0.3 ? p.clone().sub(shoulder).dot(down) / long : -1;
    return Math.min(p.y - top.bottom, collar - p.y, Math.hypot(p.x - throat.x, p.z - throat.z, Math.min(0, p.y - throat.y)) - top.neck, top.sleeve * long - along, 0.2);
  };
}

/** A blouse or a shirt, cut from the body itself and moved outwards a little. */
export function top(people: People, shape: Shape, cut: Top, sleeves = false): BufferGeometry {
  return once(`top ${shape} ${sleeves} ${JSON.stringify(cut)}`, () => {
    const edge = inside(people, shape, cut), { neck, upperL } = people.person(shape).joints, { under } = cut;
    // The shoulders of the model end close to the neck, so the opening is finished with the foot of the neck itself.
    const tri = sleeves ? people.index("arms") : [...people.index("torso"), ...people.index("arms"), ...people.keep(people.index("head"), i => people.at(shape)[i * 3 + 1] < neck[1] + 0.04)];
    const showing = (i: number, p: Vector3) => under && p.x > 0 ? Math.min(edge(i), Math.max(beneath(p.x, p.y, upperL[1], under) + 0.025, upperL[1] - 0.1 - p.y)) : edge(i);
    return people.cut(shape, people.keep(tri, i => edge(i) > -0.05), {
      still: true,
      push: (i, p, n) => p.addScaledVector(n, cut.thick * (1 + 0.45 * Math.sin(p.y * 46 + p.x * 21 + Math.sin(p.z * 30) * 2) * ease(0.02, 0.1, edge(i)))),
      extra: { edge: showing },
    });
  });
}

/** Cloth that ends exactly at its hem, however rough the shape under it, with a woven border. */
export function woven(s: Surfaces, colour: string, border: string, more: MeshStandardMaterialParameters & { across?: number; band?: number; metal?: number; /** Drawn as if it were this many metres nearer, so what is under it never pokes through. */ over?: number } = {}): MeshStandardMaterial {
  const { across = 60, band = 0.02, metal = 0.75, over = 0, ...rest } = more;
  const m = new MeshStandardMaterial({ color: colour, roughness: 0.82, normalMap: bumps(s.weave, across), normalScale: new Vector2(0.14, 0.14), side: 2, ...rest });
  return hem(m, `
    float rib = smoothstep(band * .22, band * .3, vEdge) * (1. - smoothstep(band, band * 1.08, vEdge));
    diffuseColor.rgb = mix(diffuseColor.rgb, trim, rib);`, `
    metalnessFactor = mix(metalnessFactor, metal, rib); roughnessFactor = mix(roughnessFactor, .42, rib);`, undefined,
    { over: { value: over }, band: { value: band }, metal: { value: metal }, trim: { value: new Color(border) } });
}
type Dye = { over: IUniform<number>; band: IUniform<number>; metal: IUniform<number>; trim: IUniform<Color> };
const plain = (): Dye => ({ over: { value: 0 }, band: { value: 0 }, metal: { value: 0 }, trim: { value: new Color() } });

/** Cuts a surface off where its \`edge\` drops below zero, and lets the caller colour it by distance from that edge. */
export function hem<M extends MeshStandardMaterial | MeshPhysicalMaterial>(m: M, colour = "", shine = "", cut = "if (vEdge < 0.) discard;", dye = plain()): M {
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, dye);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float edge; varying float vEdge; uniform float over;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvEdge = edge;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nif (over > 0.) gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1. - over / length(mvPosition.xyz)), 1.);");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vEdge; uniform float band, metal; uniform vec3 trim;")
      .replace("#include <map_fragment>", `#include <map_fragment>\n${cut}\n${colour}`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\n${shine}`);
  };
  m.customProgramCacheKey = () => cut + colour + shine;
  return m;
}
