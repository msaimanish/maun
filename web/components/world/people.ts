import { BufferAttribute, BufferGeometry, Color, Quaternion, SRGBColorSpace, Texture, TextureLoader, Vector3 } from "three";

export type Shape = "man" | "strong" | "heavy" | "elder" | "gaunt" | "woman" | "crone" | "child" | "ghost";
export type Part = "head" | "torso" | "arms" | "legs" | "teeth" | "tongue" | "lashes";
export type Move = "open" | "part" | "round" | "wide" | "smile" | "sad" | "blink" | "frown" | "worry" | "gripL" | "gripR" | "flatL" | "flatR" | "nod";
/** Where a line leaves the skin. `near` is the closest numbered point, for its bones. */
type Touch = { at: Vector3; normal: Vector3; far: number; near: number };
type Point = [x: number, y: number, z: number];
type Mark = "mouth" | "lip" | "nose" | "nostril" | "brow" | "crown" | "forehead" | "chin" | "lobe" | "top" | "back";
type Person = { tall: number; joints: Record<string, Point>; eye: Point; ball: number; marks: Record<Mark, Point>; /** Where the left fingers end, and which way they point. */ tips: number[][] };
type Book = { metres: number; small: number; names: string[]; parents: (string | null)[]; /** The part of the skin's picture that shows the face. */ face: [number, number, number, number]; palm: Point; fingers: Point; data: Record<string, [at: number, count: number, kind: string]>; people: Record<Shape, Person> };

const KINDS = { uint8: Uint8Array, uint16: Uint16Array, int16: Int16Array } as const;

/** The human models, made from MakeHuman's open model by scripts/build_people.py. */
export type People = ReturnType<typeof open>;

let coming: Promise<People> | null = null;
/** Fetched once, however often the world is rebuilt. Calls `step` as each of its six files arrives. */
export function loadPeople(step: () => void = () => {}): Promise<People> {
  coming ??= (async () => {
    const get = async (name: string) => {
      const reply = await fetch(`/people/${name}`);
      if (!reply.ok) throw new Error(`${name} didn't load`);
      return reply;
    };
    const counted = <T,>(file: Promise<T>) => file.then(done => (step(), done));
    const skin = (name: string) => new TextureLoader().loadAsync(`/people/${name}.jpg`).then(t => Object.assign(t, { colorSpace: SRGBColorSpace, anisotropy: 4, flipY: true }));
    const [book, bytes, man, woman, old, body] = await Promise.all([
      counted(get("people.json").then(r => r.json() as Promise<Book>)), counted(get("people.bin").then(r => r.arrayBuffer())),
      counted(skin("face_man")), counted(skin("face_woman")), counted(skin("face_old")), counted(skin("body_man")),
    ]);
    return open(book, bytes, { man, woman, old, body });
  })();
  coming.catch(() => (coming = null));
  return coming;
}

export function open(book: Book, bytes: ArrayBuffer, skins: Record<"man" | "woman" | "old" | "body", Texture>) {
  const read = (name: string) => {
    const [at, count, kind] = book.data[name];
    return new KINDS[kind as keyof typeof KINDS](bytes, at, count);
  };
  const source = read("source"), uv = read("uv"), bones = read("bones"), weights = read("weights"), count = source.length;
  const places = new Map<Shape, Float32Array>(), facing = new Map<Shape, Float32Array>(), index = (part: Part) => read(`index_${part}`);
  const at = (shape: Shape) => {
    if (!places.has(shape)) places.set(shape, Float32Array.from(read(`shape_${shape}`), n => n * book.metres));
    return places.get(shape)!;
  };
  /** Which way the skin faces at every point. Points split for the skin's picture still count as one, so no seams show. */
  const normals = (shape: Shape) => {
    if (facing.has(shape)) return facing.get(shape)!;
    const p = at(shape), sum = new Float32Array(20000 * 3), a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (const part of ["torso", "arms", "legs", "head", "teeth", "tongue", "lashes"] as Part[]) {
      const tri = index(part);
      for (let i = 0; i < tri.length; i += 3) {
        a.fromArray(p, tri[i] * 3);
        b.fromArray(p, tri[i + 1] * 3).sub(a);
        c.fromArray(p, tri[i + 2] * 3).sub(a);
        b.cross(c);
        for (let k = 0; k < 3; k++) {
          const s = source[tri[i + k]] * 3;
          sum[s] += b.x;
          sum[s + 1] += b.y;
          sum[s + 2] += b.z;
        }
      }
    }
    const out = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) a.fromArray(sum, source[i] * 3).normalize().toArray(out, i * 3);
    facing.set(shape, out);
    return out;
  };

  const flats = new Map<string, { by: Float32Array; deep: number; wide: number }>();
  /**
   * How each point moves when a hand is held flat, with its fingers straight and side by side. The model's own fingers are spread and curled.
   * `deep` is how far the palm stands out from the wrist, and `wide` how far the little finger's side does.
   */
  function flat(shape: Shape, side: "L" | "R") {
    const key = shape + side;
    if (flats.has(key)) return flats.get(key)!;
    const p = at(shape), tri = index("arms"), s = side === "L" ? 1 : -1, { joints, tips } = book.people[shape], wrist = new Vector3(...joints[`hand${side}`]);
    const palm = new Vector3(book.palm[0] * s, book.palm[1], book.palm[2]).normalize(), on = new Vector3(book.fingers[0] * s, book.fingers[1], book.fingers[2]);
    on.addScaledVector(palm, -on.dot(palm)).normalize();
    const ends = tips.map(([x, y, z]) => new Vector3(x * s, y, z)), long = ends[2].distanceTo(wrist), thumbward = ends[1].clone().sub(ends[4]);
    thumbward.addScaledVector(palm, -thumbward.dot(palm)).addScaledVector(on, -thumbward.dot(on)).normalize();

    // How far each point is from the nearest fingertip, going along the skin.
    const where = new Map<number, Vector3>(), edges: [number, number, number][] = [];
    for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = tri[i + k], b = tri[i + ((k + 1) % 3)];
      if (p[a * 3] * s < 0 || weightOn(a, `hand${side}`) < 0.3 || weightOn(b, `hand${side}`) < 0.3) continue;
      const from = new Vector3().fromArray(p, a * 3), to = new Vector3().fromArray(p, b * 3);
      where.set(source[a], from);
      where.set(source[b], to);
      edges.push([source[a], source[b], from.distanceTo(to)]);
    }
    const far = new Map<number, number>(), owner = new Map<number, number>();
    ends.forEach((end, n) => {
      let best = -1, near = Infinity;
      for (const [i, q] of where) if (q.distanceTo(end) < near) [best, near] = [i, q.distanceTo(end)];
      far.set(best, 0);
      owner.set(best, n);
    });
    for (let more = true; more;) {
      more = false;
      for (const [a, b, size] of edges) for (const [i, j] of [[a, b], [b, a]]) {
        const d = (far.get(i) ?? Infinity) + size;
        if (d < (far.get(j) ?? Infinity) - 1e-6) {
          far.set(j, d);
          owner.set(j, owner.get(i)!);
          more = true;
        }
      }
    }

    const by = new Float32Array(20000 * 3), STEP = long * 0.04, q = new Vector3(), spin = new Quaternion();
    for (let n = 0; n < 5; n++) {
      const root = (n ? 0.56 : 0.5) * long, straight = (n ? 0.36 : 0.26) * long, count = Math.ceil(root / STEP) + 1, mine = [...far].filter(([i, d]) => owner.get(i) === n && d <= root + STEP);
      // The line down the middle of the finger, from its tip.
      let line = Array.from({ length: count }, (_, k) => {
        const sum = new Vector3();
        let all = 0;
        for (const [i, d] of mine) {
          const w = Math.max(0, 1 - Math.abs(d / STEP - k));
          sum.addScaledVector(where.get(i)!, w);
          all += w;
        }
        return all ? sum.divideScalar(all) : ends[n].clone();
      });
      for (let pass = 0; pass < 3; pass++) line = line.map((c, k) => (k && k < count - 1 ? c.clone().multiplyScalar(2).add(line[k - 1]).add(line[k + 1]).divideScalar(4) : c));
      const way = line.map((_, k) => line[Math.max(0, k - 1)].clone().sub(line[Math.min(count - 1, k + 1)]).normalize());
      const goal = on.clone().addScaledVector(thumbward, n ? (n - 2.3) * 0.05 : 0.35).addScaledVector(palm, n ? 0.16 : -0.22).normalize();
      const bent = way.map((w, k) => {
        const t = Math.min(1, Math.max(0, (root - k * STEP) / (root - straight)));
        return w.clone().lerp(goal, t * t * (3 - 2 * t)).normalize();
      });
      const moved = line.map(c => c.clone());
      for (let k = count - 2; k >= 0; k--) moved[k].copy(moved[k + 1]).addScaledVector(bent[k].clone().add(bent[k + 1]).normalize(), line[k].distanceTo(line[k + 1]));
      for (const [i, d] of mine) {
        if (d >= root) continue;
        const k = Math.min(count - 2, Math.floor(d / STEP)), t = d / STEP - k, home = where.get(i)!;
        q.copy(home).sub(line[k]).addScaledVector(line[k + 1].clone().sub(line[k]), -t);
        spin.setFromUnitVectors(way[k].clone().lerp(way[k + 1], t).normalize(), bent[k].clone().lerp(bent[k + 1], t).normalize());
        q.applyQuaternion(spin).add(moved[k]).addScaledVector(moved[k + 1].clone().sub(moved[k]), t).sub(home).toArray(by, i * 3);
      }
    }
    // The skin between two fingers follows both of them.
    for (let pass = 0; pass < 6; pass++) {
      const sum = new Map<number, [Vector3, number]>();
      for (const [a, b] of edges) for (const [i, j] of [[a, b], [b, a]]) {
        if (far.get(i)! < long * 0.3) continue;
        if (!sum.has(i)) sum.set(i, [new Vector3(), 0]);
        const own = sum.get(i)!;
        own[0].add(q.fromArray(by, j * 3));
        own[1]++;
      }
      for (const [i, [all, many]] of sum) q.fromArray(by, i * 3).lerp(all.divideScalar(many), 0.6).toArray(by, i * 3);
    }
    let deep = 0, wide = 0;
    for (const [i, home] of where) {
      q.fromArray(by, i * 3).add(home).sub(wrist);
      if (q.dot(on) < 0.02) continue;
      deep = Math.max(deep, q.dot(palm));
      wide = Math.max(wide, -q.dot(thumbward));
    }
    flats.set(key, { by, deep, wide });
    return flats.get(key)!;
  }

  /** The bones that move one point, for cloth that lies on it. */
  const bonesOf = (i: number) => [0, 1, 2, 3].map(c => [bones[i * 4 + c], weights[i * 4 + c]] as [bone: number, weight: number]);
  /** Hands an arm's pull over to the collarbone, all of it next to the neck and none of it out at the shoulder. */
  function settle(all: [bone: number, weight: number][], away: number) {
    const t = Math.min(1, Math.max(0, (away - 0.1) / 0.07)), give = 1 - t * t * (3 - 2 * t);
    for (const side of ["L", "R"]) {
      const arm = all.find(([bone, weight]) => weight && bone === book.names.indexOf(`upper${side}`)), collar = book.names.indexOf(`collar${side}`);
      if (!arm || !give) continue;
      const moved = Math.round(arm[1] * give), to = all.find(([bone, weight]) => weight && bone === collar) ?? all.find(([, weight]) => !weight);
      if (!to) continue;
      arm[1] -= moved;
      to[1] += moved;
      to[0] = collar;
    }
    return all;
  }

  /** Some of the triangles, as a shape of their own. `push` moves each point outwards, for hair and cloth. */
  function cut(shape: Shape, tri: ArrayLike<number>, { moves = [], face = false, still = false, push, extra }: {
    moves?: Move[]; /** Part of the head, which has its own picture and no bones. */ face?: boolean; /** Next to the neck, the shoulder stays put when an arm moves, so it always meets the head. */ still?: boolean; push?: (i: number, p: Vector3, n: Vector3) => Vector3; extra?: Record<string, (i: number, p: Vector3) => number>;
  } = {}): BufferGeometry {
    const from = new Map<number, number>(), order: number[] = [], p = at(shape), n = normals(shape);
    const wired = Array.from(tri, i => {
      if (!from.has(i)) from.set(i, order.push(i) - 1);
      return from.get(i)!;
    });
    const g = new BufferGeometry(), pick = (all: ArrayLike<number>, size: number, scale = 1) => {
      const out = new Float32Array(order.length * size);
      order.forEach((i, k) => { for (let c = 0; c < size; c++) out[k * size + c] = all[i * size + c] * scale; });
      return new BufferAttribute(out, size);
    };
    const position = pick(p, 3), normal = pick(n, 3), a = new Vector3(), b = new Vector3();
    if (push) order.forEach((i, k) => {
      push(i, a.fromBufferAttribute(position, k), b.fromBufferAttribute(normal, k));
      position.setXYZ(k, a.x, a.y, a.z);
    });
    g.setAttribute("position", position);
    g.setAttribute("normal", normal);
    const seen = pick(uv, 2, 1 / 65535), [left, low, wide, tall] = book.face;
    if (face) for (let k = 0; k < order.length; k++) seen.setXY(k, (seen.getX(k) - left) / wide, (seen.getY(k) - low) / tall);
    g.setAttribute("uv", seen);
    if (!face) {
      const joined = order.map(i => {
        const all = bonesOf(i);
        return still ? settle(all, Math.hypot(p[i * 3], p[i * 3 + 2] - book.people[shape].joints.neck[2])) : all;
      });
      g.setAttribute("skinIndex", new BufferAttribute(Uint8Array.from(joined.flatMap(all => all.map(([bone]) => bone))), 4));
      g.setAttribute("skinWeight", new BufferAttribute(Uint8Array.from(joined.flatMap(all => all.map(([, weight]) => weight))), 4, true));
    }
    for (const [name, value] of Object.entries(extra ?? {})) {
      g.setAttribute(name, new BufferAttribute(Float32Array.from(order, (i, k) => value(i, a.fromBufferAttribute(position, k))), 1));
    }
    if (moves.length) {
      g.morphTargetsRelative = true;
      g.morphAttributes.position = moves.map(name => {
        const out = new Float32Array(order.length * 3), side = name === "flatL" ? "L" : name === "flatR" ? "R" : null;
        if (side) {
          const by = flat(shape, side).by;
          order.forEach((i, k) => { for (let c = 0; c < 3; c++) out[k * 3 + c] = by[source[i] * 3 + c]; });
          return Object.assign(new BufferAttribute(out, 3), { name });
        }
        if (name === "nod") {
          // The head turns as one piece, so when it bends, the foot of the neck has to stay behind with the shoulders. This is for one radian.
          const [, y, z] = book.people[shape].joints.neck;
          order.forEach((i, k) => {
            const stays = 1 - weightOn(i, "neck", "head");
            out[k * 3 + 1] = stays * (p[i * 3 + 2] - z);
            out[k * 3 + 2] = stays * (y - p[i * 3 + 1]);
          });
          return Object.assign(new BufferAttribute(out, 3), { name });
        }
        const ids = read(`at_${name}`), by = read(`move_${name}`);
        ids.forEach((i, j) => {
          const k = from.get(i);
          if (k !== undefined) for (let c = 0; c < 3; c++) out[k * 3 + c] = by[j * 3 + c] * book.small;
        });
        return Object.assign(new BufferAttribute(out, 3), { name });
      });
    }
    g.setIndex(wired);
    return g;
  }

  /** Only the triangles whose three corners all pass, or with `some`, any one of them. */
  const keep = (tri: ArrayLike<number>, test: (i: number) => boolean, some = false) => {
    const out: number[] = [];
    for (let i = 0; i < tri.length; i += 3) if (some ? test(tri[i]) || test(tri[i + 1]) || test(tri[i + 2]) : test(tri[i]) && test(tri[i + 1]) && test(tri[i + 2])) out.push(tri[i], tri[i + 1], tri[i + 2]);
    return out;
  };

  /** One part of a body as plain numbers: each triangle's corner and two sides, and the ball round every sixteen of them. */
  type Mesh = { tri: ArrayLike<number>; sides: Float64Array; balls: Float64Array };
  const meshes = new Map<string, Mesh>(), TOGETHER = 16;
  const meshOf = (shape: Shape, part: Part): Mesh => {
    const key = shape + part, known = meshes.get(key);
    if (known) return known;
    const p = at(shape), tri = index(part), many = tri.length / 3, sides = new Float64Array(many * 9), balls = new Float64Array(Math.ceil(many / TOGETHER) * 4);
    for (let i = 0; i < many; i++) for (let c = 0; c < 3; c++) {
      const from = p[tri[i * 3] * 3 + c];
      sides[i * 9 + c] = from;
      sides[i * 9 + 3 + c] = p[tri[i * 3 + 1] * 3 + c] - from;
      sides[i * 9 + 6 + c] = p[tri[i * 3 + 2] * 3 + c] - from;
    }
    for (let ball = 0; ball * 4 < balls.length; ball++) {
      const first = ball * TOGETHER * 3, last = Math.min(tri.length, first + TOGETHER * 3), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
      for (let k = first; k < last; k++) for (let c = 0; c < 3; c++) {
        low[c] = Math.min(low[c], p[tri[k] * 3 + c]);
        high[c] = Math.max(high[c], p[tri[k] * 3 + c]);
      }
      balls.set([(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2, Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2 + 1e-6], ball * 4);
    }
    const made = { tri, sides, balls };
    meshes.set(key, made);
    return made;
  };

  /** Finds the skin along a straight line, so beads, marks and cloth can rest on it. Returns the outermost hit.
   *  Dressing everybody asks this thousands of times, so it skips every ball of triangles that the line misses. */
  const touch = (shape: Shape, parts: Part[], from: Vector3, way: Vector3, only?: (i: number) => boolean): Touch | null => {
    const { x: ox, y: oy, z: oz } = from, { x: dx, y: dy, z: dz } = way, long = dx * dx + dy * dy + dz * dz, n = normals(shape);
    let best = -Infinity, hit: { tri: ArrayLike<number>; i: number; u: number; w: number } | null = null;
    for (const part of parts) {
      const { tri, sides, balls } = meshOf(shape, part), many = tri.length / 3;
      for (let ball = 0; ball * 4 < balls.length; ball++) {
        const cx = balls[ball * 4] - ox, cy = balls[ball * 4 + 1] - oy, cz = balls[ball * 4 + 2] - oz, size = balls[ball * 4 + 3], along = cx * dx + cy * dy + cz * dz;
        if ((cx * cx + cy * cy + cz * cz) * long - along * along > size * size * long) continue;
        for (let i = ball * TOGETHER, end = Math.min(many, i + TOGETHER); i < end; i++) {
          const k = i * 9, ax = sides[k + 3], ay = sides[k + 4], az = sides[k + 5], bx = sides[k + 6], by = sides[k + 7], bz = sides[k + 8];
          const hx = dy * bz - dz * by, hy = dz * bx - dx * bz, hz = dx * by - dy * bx, d = ax * hx + ay * hy + az * hz;
          if (Math.abs(d) < 1e-12) continue;
          const sx = ox - sides[k], sy = oy - sides[k + 1], sz = oz - sides[k + 2], u = (sx * hx + sy * hy + sz * hz) / d;
          if (u < 0 || u > 1) continue;
          const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, w = (dx * qx + dy * qy + dz * qz) / d;
          if (w < 0 || u + w > 1) continue;
          const t = (bx * qx + by * qy + bz * qz) / d;
          if (t <= best || (only && !only(tri[i * 3]))) continue;
          best = t;
          hit = { tri, i: i * 3, u, w };
        }
      }
    }
    if (!hit) return null;
    const { tri, i, u, w } = hit, h = new Vector3(), normal = new Vector3().fromArray(n, tri[i] * 3).multiplyScalar(1 - u - w).addScaledVector(h.fromArray(n, tri[i + 1] * 3), u).addScaledVector(h.fromArray(n, tri[i + 2] * 3), w).normalize();
    return { at: from.clone().addScaledVector(way, best), normal, far: best, near: tri[i] };
  };

  const grown = new Map<boolean, Float32Array>();
  /** How thick the hair is at each point, from 0 to 255, softened so the hairline has no steps in it. */
  const hair = (woman: boolean) => {
    if (grown.has(woman)) return grown.get(woman)!;
    const raw = read(woman ? "hair_woman" : "hair_man"), tri = index("head"), all = new Float32Array(20000);
    for (let i = 0; i < count; i++) all[source[i]] = Math.max(all[source[i]], raw[i]);
    for (let pass = 0; pass < 2; pass++) {
      const sum = new Float32Array(20000), n = new Float32Array(20000);
      for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) {
        const a = source[tri[i + k]], b = source[tri[i + ((k + 1) % 3)]];
        sum[a] += all[b];
        n[a]++;
        sum[b] += all[a];
        n[b]++;
      }
      for (let i = 0; i < all.length; i++) if (n[i]) all[i] = (all[i] + sum[i] / n[i]) / 2;
    }
    const out = Float32Array.from({ length: count }, (_, i) => (all[source[i]] < 6 ? 0 : all[source[i]]));
    grown.set(woman, out);
    return out;
  };

  const weightOn = (i: number, ...names: string[]) => {
    let sum = 0;
    for (let c = 0; c < 4; c++) if (names.includes(book.names[bones[i * 4 + c]])) sum += weights[i * 4 + c];
    return sum / 255;
  };
  return {
    names: book.names, parents: book.parents, palm: book.palm, fingers: book.fingers, skins, index, keep, cut, touch, at, weightOn,
    bonesOf,
    person: (shape: Shape) => book.people[shape],
    hair, flat,
  };
}

/** The skin's picture is stored a little dark, so that it can also lighten. */
export const skinColour = (colour: string) => new Color(colour).multiplyScalar(1.5);
