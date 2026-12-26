import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Mesh, SphereGeometry, Vector3, type Material } from "three";

export const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
export type Path = [x: number, y: number, z: number][];

/** The same scatter every time. */
export function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Joins the two edges where a surface wraps round, so no line shows. */
function closeSeam(g: BufferGeometry, columns: number, rows: number) {
  g.computeVertexNormals();
  const n = g.attributes.normal as BufferAttribute, a = v(0, 0, 0), b = v(0, 0, 0);
  for (let row = 0; row < rows; row++) {
    const first = row * (columns + 1), last = first + columns;
    a.fromBufferAttribute(n, first).add(b.fromBufferAttribute(n, last)).normalize();
    n.setXYZ(first, a.x, a.y, a.z);
    n.setXYZ(last, a.x, a.y, a.z);
  }
}

/** A sheet of points, wrapped into a tube. */
export function wrap(columns: number, rows: number, point: (across: number, up: number) => [x: number, y: number, z: number, u: number, v: number]): BufferGeometry {
  const at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let row = 0; row < rows; row++) for (let i = 0; i <= columns; i++) {
    const [x, y, z, s, t] = point(i / columns, row / (rows - 1));
    at.push(x, y, z);
    uv.push(s, t);
    if (row < rows - 1 && i < columns) {
      const k = row * (columns + 1) + i;
      index.push(k, k + 1, k + columns + 1, k + 1, k + columns + 2, k + columns + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  closeSeam(g, columns, rows);
  return g;
}

type LimbOptions = { sides?: number; rings?: number; /** How knotted it is. */ gnarl?: number; /** Metres covered by one tile of texture. */ tile?: number };

/** A tube whose thickness changes along its length: branches, roots, arms and hair. */
export function limb(path: Vector3[], radius: (t: number) => number, { sides = 7, rings = 9, gnarl = 0, tile = 1 }: LimbOptions = {}): BufferGeometry {
  const curve = new CatmullRomCurve3(path), frames = curve.computeFrenetFrames(rings), long = curve.getLength(), out = v(0, 0, 0);
  const around = Math.max(1, Math.round((2 * Math.PI * radius(0.3)) / tile)), twist = path[0].x * 3 + path[0].z * 5;
  return wrap(sides, rings + 1, (across, up) => {
    const a = across * Math.PI * 2, i = Math.round(up * rings), p = curve.getPoint(up);
    const knots = Math.sin(a * 3 + up * 4 + twist) * 0.5 + Math.sin(a * 7 - up * 6 + twist) * 0.32 + Math.sin(a * 13 + up * 11) * 0.16;
    out.copy(frames.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a)).multiplyScalar(radius(up) * (1 + gnarl * knots));
    return [p.x + out.x, p.y + out.y, p.z + out.z, across * around, (up * long) / (tile * 2)];
  });
}
export const taper = (from: number, to: number) => (t: number) => from + (to - from) * t ** 0.8;
export const points = (path: Path) => path.map(p => v(...p));

/** A soft lump or hollow on the front of a head. x and y are where it is, from -1 to 1, then how wide, how tall and how high. */
export type Lump = [x: number, y: number, wide: number, tall: number, high: number];

/** Presses a face into a ball, the way a sculptor adds clay with a thumb. Lumps away from the middle appear on both sides. */
export function sculpt(size: number, [sx, sy, sz]: [number, number, number], lumps: Lump[], jaw: number, rough = 0): BufferGeometry {
  const columns = 112, g = new SphereGeometry(1, columns, 84), at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i), front = Math.min(1, Math.max(0, z / 0.35));
    let r = 1;
    for (const [cx, cy, wide, tall, high] of lumps) {
      const lump = (side: number) => Math.exp(-(((x - side * cx) / wide) ** 2) - ((y - cy) / tall) ** 2);
      r += high * front * (cx ? lump(1) + lump(-1) : lump(1));
    }
    r += rough * (Math.sin(x * 19 + y * 7) * Math.sin(y * 23 + z * 5) + 0.5 * Math.sin(z * 41 + x * 13));
    const low = Math.min(1, Math.max(0, (-y - 0.05) / 0.95)), narrow = 1 - jaw * low * low * (3 - 2 * low);
    at.setXYZ(i, x * r * size * sx * narrow, y * r * size * sy, z * r * size * sz * (z < 0 ? 0.96 : 1 - 0.1 * low));
  }
  closeSeam(g, columns, 85);
  return g;
}

export function mesh(geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
