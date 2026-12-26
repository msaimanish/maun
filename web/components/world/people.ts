import { BufferAttribute, BufferGeometry, Color, SRGBColorSpace, Texture, TextureLoader, Vector3 } from "three";

export type Shape = "man" | "strong" | "heavy" | "elder" | "gaunt" | "woman" | "crone" | "child" | "ghost";
export type Part = "head" | "torso" | "arms" | "legs" | "teeth" | "tongue" | "lashes";
export type Move = "open" | "part" | "round" | "wide" | "smile" | "sad" | "blink" | "frown" | "worry" | "gripL" | "gripR";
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
/** Fetched once, however often the world is rebuilt. */
export function loadPeople(): Promise<People> {
  coming ??= (async () => {
    const get = async (name: string) => {
      const reply = await fetch(`/people/${name}`);
      if (!reply.ok) throw new Error(`${name} didn't load`);
      return reply;
    };
    const skin = (name: string) => new TextureLoader().loadAsync(`/people/${name}.jpg`).then(t => Object.assign(t, { colorSpace: SRGBColorSpace, anisotropy: 4, flipY: true }));
    const [book, bytes, man, woman, old, body] = await Promise.all([get("people.json").then(r => r.json() as Promise<Book>), get("people.bin").then(r => r.arrayBuffer()), skin("face_man"), skin("face_woman"), skin("face_old"), skin("body_man")]);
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

  /** Some of the triangles, as a shape of their own. `push` moves each point outwards, for hair and cloth. */
  function cut(shape: Shape, tri: ArrayLike<number>, { moves = [], face = false, push, extra }: {
    moves?: Move[]; /** Part of the head, which has its own picture and no bones. */ face?: boolean; push?: (i: number, p: Vector3, n: Vector3) => Vector3; extra?: Record<string, (i: number, p: Vector3) => number>;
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
      g.setAttribute("skinIndex", new BufferAttribute(Uint8Array.from(order.flatMap(i => [0, 1, 2, 3].map(c => bones[i * 4 + c]))), 4));
      g.setAttribute("skinWeight", new BufferAttribute(Uint8Array.from(order.flatMap(i => [0, 1, 2, 3].map(c => weights[i * 4 + c]))), 4, true));
    }
    for (const [name, value] of Object.entries(extra ?? {})) {
      g.setAttribute(name, new BufferAttribute(Float32Array.from(order, (i, k) => value(i, a.fromBufferAttribute(position, k))), 1));
    }
    if (moves.length) {
      g.morphTargetsRelative = true;
      g.morphAttributes.position = moves.map(name => {
        const out = new Float32Array(order.length * 3), ids = read(`at_${name}`), by = read(`move_${name}`);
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

  /** Only the triangles whose three corners all pass. */
  const keep = (tri: ArrayLike<number>, test: (i: number) => boolean) => {
    const out: number[] = [];
    for (let i = 0; i < tri.length; i += 3) if (test(tri[i]) && test(tri[i + 1]) && test(tri[i + 2])) out.push(tri[i], tri[i + 1], tri[i + 2]);
    return out;
  };

  /** Finds the skin along a straight line, so beads, marks and cloth can rest on it. Returns the outermost hit. */
  const touch = (shape: Shape, parts: Part[], from: Vector3, way: Vector3, only?: (i: number) => boolean): Touch | null => {
    const p = at(shape), n = normals(shape), a = new Vector3(), e1 = new Vector3(), e2 = new Vector3(), h = new Vector3(), s = new Vector3();
    let best = -Infinity, found: Touch | null = null;
    for (const part of parts) {
      const tri = index(part);
      for (let i = 0; i < tri.length; i += 3) {
        a.fromArray(p, tri[i] * 3);
        e1.fromArray(p, tri[i + 1] * 3).sub(a);
        e2.fromArray(p, tri[i + 2] * 3).sub(a);
        h.crossVectors(way, e2);
        const d = e1.dot(h);
        if (Math.abs(d) < 1e-12) continue;
        s.copy(from).sub(a);
        const u = s.dot(h) / d;
        if (u < 0 || u > 1) continue;
        s.cross(e1);
        const w = way.dot(s) / d;
        if (w < 0 || u + w > 1) continue;
        const t = e2.dot(s) / d;
        if (t <= best || (only && !only(tri[i]))) continue;
        best = t;
        const normal = new Vector3().fromArray(n, tri[i] * 3).multiplyScalar(1 - u - w).addScaledVector(h.fromArray(n, tri[i + 1] * 3), u).addScaledVector(h.fromArray(n, tri[i + 2] * 3), w).normalize();
        found = { at: from.clone().addScaledVector(way, t), normal, far: t, near: tri[i] };
      }
    }
    return found;
  };

  const weightOn = (i: number, ...names: string[]) => {
    let sum = 0;
    for (let c = 0; c < 4; c++) if (names.includes(book.names[bones[i * 4 + c]])) sum += weights[i * 4 + c];
    return sum / 255;
  };
  return {
    names: book.names, parents: book.parents, palm: book.palm, fingers: book.fingers, skins, index, keep, cut, touch, at, weightOn,
    /** The bones that move one point, for cloth that lies on it. */
    bonesOf: (i: number) => [0, 1, 2, 3].map(c => [bones[i * 4 + c], weights[i * 4 + c]] as const),
    person: (shape: Shape) => book.people[shape],
    hair: (woman: boolean) => read(woman ? "hair_woman" : "hair_man"),
  };
}

/** The skin's picture is stored a little dark, so that it can also lighten. */
export const skinColour = (colour: string) => new Color(colour).multiplyScalar(1.5);
