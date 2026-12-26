import {
  Color, ConeGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, SphereGeometry, SplineCurve,
  TorusGeometry, Vector2, Vector3, type BufferGeometry, type Material, type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Doll as Name, Held, Pose } from "../../lib/staging";
import { CLOTH_HEIGHT, clothTexture, eyeTexture, faceTexture, sheenTexture, type Cloth, type Face } from "./paint";
import { dice, limb, mesh, points, sculpt, v, wrap, type Path } from "./shape";
import { bumps, fabric, type Surfaces } from "./surfaces";

export { mesh };
/** Old varnish, for painted wood and clay. */
export const lacquer = (colour: string, map?: Texture) =>
  new MeshPhysicalMaterial({ color: map ? "#ffffff" : colour, ...(map && { map }), roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.4 });
const GOLD = new MeshStandardMaterial({ color: "#d9962f", roughness: 0.34, metalness: 1, emissive: "#1c0d00" });

export const tube = (path: Path, radius: number, material: Material, sides = 8) => mesh(limb(points(path), () => radius, { sides, rings: 16, tile: 0.2 }), material);

function turned(profile: [r: number, y: number][]): LatheGeometry {
  const curve = new SplineCurve(profile.map(([r, y]) => new Vector2(r, y)));
  return new LatheGeometry(curve.getSpacedPoints(44), 40);
}
const ease = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const hill = (x: number, wide: number) => Math.exp(-((x / wide) ** 2));

const NECK = 1.36;
const OUTLINE = {
  sari: [[0.35, 0.05], [0.335, 0.14], [0.305, 0.4], [0.268, 0.66], [0.198, 0.86], [0.218, 1], [0.222, 1.12], [0.185, 1.23], [0.082, 1.31], [0.074, 1.42]],
  dhoti: [[0.275, 0.13], [0.28, 0.2], [0.27, 0.42], [0.255, 0.66], [0.212, 0.86], [0.236, 1], [0.262, 1.14], [0.215, 1.24], [0.092, 1.31], [0.083, 1.42]],
} satisfies Record<string, [number, number][]>;

/** How far the chest is pressed flat, front to back. */
const flatten = (y: number) => 1 - 0.24 * ease(0.72, 1.05, y) * ease(1.33, 1.22, y);

/** A body and the cloth it wears, folded where cloth folds. */
function figure(shape: keyof typeof OUTLINE): BufferGeometry {
  const curve = new SplineCurve(OUTLINE[shape].map(([r, y]) => new Vector2(r, y))), sari = shape === "sari";
  return wrap(96, 66, (across, up) => {
    const a = (across - 0.5) * Math.PI * 2, away = Math.abs(a), hem = up < 0.03;
    const p = curve.getPoint(Math.max(0, (up - 0.03) / 0.97)), y = hem ? p.y + 0.05 : p.y, loose = ease(0.82, 0.12, y);
    let r = hem ? p.x * 0.9 * (up / 0.03) : p.x;
    if (sari) r *= 1 + loose * (0.05 * Math.cos(a * 30) * hill(a, 0.5) + 0.02 * Math.sin(a * 11 + y * 6) + 0.012 * Math.sin(a * 23 - y * 9));
    else {
      // The cloth passes between the legs, so it dips in the middle.
      r *= 1 - loose * (0.3 * hill(a, 0.24) + 0.2 * hill(away - Math.PI, 0.3));
      r *= 1 + loose * (0.026 * Math.sin(away * 17 + y * 16) + 0.02 * Math.sin(away * 9 - y * 11)) + 0.045 * hill(away - 0.42, 0.3) * hill(y - 1.12, 0.07);
    }
    if (sari) r *= 1 + 0.07 * hill(away - 0.45, 0.3) * hill(y - 1.07, 0.075);
    r *= 1 + 0.02 * Math.sin(a * 5 + 1) * hill(y - 0.86, 0.08); // cloth gathered at the waist
    return [Math.sin(a) * r * 1.03, y, Math.cos(a) * r * flatten(y), across, y / CLOTH_HEIGHT];
  });
}
const BODY = { sari: figure("sari"), dhoti: figure("dhoti") };

/** Where the parts of a face are, on a ball one unit wide. */
const EYE = { x: 0.34, y: -0.02 };
const face = (woman: boolean) => sculpt(0.25, [0.92, 1.1, 0.97], [
  [EYE.x, EYE.y, 0.17, 0.12, -0.12], // sockets
  [0.3, 0.2, 0.2, 0.07, woman ? 0.02 : 0.055], // brow
  [0, -0.06, 0.07, 0.17, 0.1], [0, -0.26, 0.075, 0.1, woman ? 0.17 : 0.2], [0, -0.33, 0.08, 0.055, 0.09], [0.1, -0.35, 0.05, 0.05, 0.075], // nose
  [0.46, -0.3, 0.2, 0.17, 0.05], [0.5, -0.62, 0.2, 0.16, woman ? 0 : -0.03], // cheeks
  [0.17, -0.44, 0.04, 0.1, -0.02], [0, -0.44, 0.03, 0.05, -0.025],
  [0, -0.505, 0.17, 0.042, 0.075], [0, -0.553, 0.2, 0.014, -0.045], [0, -0.6, 0.13, 0.042, 0.08], [0, -0.68, 0.14, 0.035, -0.025], // lips
  [0, -0.85, 0.17, 0.12, woman ? 0.05 : 0.09],
], woman ? 0.27 : 0.2);
const HEAD = { woman: face(true), man: face(false) };

/** Hair that grows out of the skull: high on the forehead, down past the ears, and low on the neck. */
const scalp = (woman: boolean) => wrap(110, 80, (across, up) => {
  const round = (across - 0.5) * Math.PI * 2, down = (1 - up) * Math.PI, away = Math.abs(round), y = Math.cos(down), x = Math.sin(round) * Math.sin(down), z = Math.cos(round) * Math.sin(down);
  const line = 0.6 - 0.1 * hill(away, 0.35) - 1.2 * ease(0.75, 2.1, away) + 0.012 * Math.sin(round * 40), grown = ease(line - 0.02, line + 0.13, y);
  const parting = woman ? 0.012 * hill(x, 0.035) * ease(-0.2, 0.1, z) : 0;
  // Bare skin hides the rest of this shell, deep inside the head.
  const r = 0.15 + grown * (0.117 - parting) + 0.0018 * grown * Math.sin(round * 34);
  return [x * r * 0.94, y * r * 1.1, z * r * 0.985, across, up];
});
const HAIR = { sari: scalp(true), dhoti: scalp(false) };

/** A palm, four fingers and a thumb. It hangs down and faces inwards. */
const HAND = mergeGeometries([
  new SphereGeometry(0.04, 18, 14).scale(0.9, 1.15, 0.5).translate(0, -0.03, 0),
  ...[-1.5, -0.5, 0.5, 1.5].map(i => limb(points([[i * 0.0165, -0.055, 0], [i * 0.019, -0.095 + Math.abs(i) * 0.004, 0.006], [i * 0.0185, -0.13 + Math.abs(i) * 0.008, 0.022]]), t => 0.0112 - t * 0.0035 + (t > 0.94 ? -0.004 : 0), { sides: 7, rings: 8 })),
  limb(points([[0.026, -0.015, 0.004], [0.048, -0.045, 0.02], [0.046, -0.078, 0.034]]), t => 0.0128 - t * 0.004, { sides: 7, rings: 7 }),
].map(g => { g.deleteAttribute("uv"); return g; }));

const FOOT = mergeGeometries([
  new SphereGeometry(1, 20, 14).scale(0.047, 0.036, 0.095).translate(0, 0.03, 0.045),
  limb(points([[0, 0.03, -0.01], [0, 0.12, -0.005], [0, 0.32, 0]]), t => 0.036 + t * 0.02, { sides: 12, rings: 8 }),
  ...[-2, -1, 0, 1, 2].map(i => new SphereGeometry(0.0125 - i * 0.0014, 10, 8).scale(1, 0.85, 1.4).translate(i * 0.0185, 0.02, 0.137 - Math.abs(i + 1) * 0.009)),
].map(g => { g.deleteAttribute("uv"); return g; }));

/** Many thin locks, joined into one shape. */
export function locks(paths: Path[], thick: number, strands: number, spread: number, seed = 1): BufferGeometry {
  const roll = dice(seed);
  return mergeGeometries(paths.flatMap(path => Array.from({ length: strands }, () => {
    const shift = v(roll() - 0.5, roll() * 0.4 - 0.2, roll() - 0.5).multiplyScalar(spread * 2);
    return limb(points(path).map((p, i) => p.addScaledVector(shift, 0.35 + i * 0.35)), t => thick * (1 - t * 0.85), { sides: 4, rings: 8, tile: 0.1 });
  })));
}

type Look = {
  cloth: Cloth; face: Face; shape: "sari" | "dhoti"; size?: number; girth?: number;
  hair?: string; style?: "bun" | "topknot" | "short" | "plait" | "cap" | "bald"; turban?: string; crown?: boolean; many?: boolean;
};
const SKIN = "#b9713a", FAIR = "#c98a4c", DARK = "#8a4a24", BLACK = "#120a08";

// The three suitors are the same doll. Only their voices may tell them apart.
const SUITOR: Look = {
  shape: "dhoti", hair: BLACK, style: "topknot", face: { skin: SKIN, tilak: "ash" },
  cloth: { skin: SKIN, skirt: "#e6d3ab", top: "#e6d3ab", trim: "#8f2a12", mark: "#f3b03a", bare: true, thread: true },
};
const CHILD = (skirt: string): Look => ({
  shape: "dhoti", size: 0.55, hair: BLACK, style: "topknot", face: { skin: FAIR, tilak: "dot", wide: true },
  cloth: { skin: FAIR, skirt, top: skirt, trim: "#f3b03a", mark: "#8f1d12" },
});
const BANDIT: Look = {
  shape: "dhoti", hair: BLACK, style: "short", turban: "#2a1210", face: { skin: DARK, mask: "#1d0f12", wide: true, brows: "#000" },
  cloth: { skin: DARK, skirt: "#241518", top: "#38191a", trim: "#5c1d14", mark: "#a2512a" },
};
const LOOKS: Record<Name, Look> = {
  king: {
    shape: "dhoti", size: 1.12, crown: true, hair: BLACK, style: "short", face: { skin: SKIN, moustache: "thick", tilak: "line" },
    cloth: { skin: SKIN, skirt: "#f0c14f", top: "#7c1420", trim: "#a51f22", mark: "#fff0b8", necklace: true },
  },
  suraj: {
    shape: "dhoti", girth: 0.9, hair: BLACK, style: "topknot", face: { skin: FAIR, tilak: "ash" },
    cloth: { skin: FAIR, skirt: "#f2dfae", top: FAIR, trim: "#d9601a", mark: "#8f1d12", bare: true, thread: true },
  },
  chandan: {
    shape: "dhoti", size: 1.06, girth: 1.22, turban: "#c9341d", hair: BLACK, style: "short", face: { skin: DARK, moustache: "thick", tilak: "line" },
    cloth: { skin: DARK, skirt: "#1f6b4a", top: DARK, trim: "#f0a92c", mark: "#fff0b8", bare: true, necklace: true },
  },
  meera: {
    shape: "sari", hair: BLACK, style: "bun", face: { skin: FAIR, tilak: "dot", ring: true, wide: true },
    cloth: { skin: FAIR, skirt: "#c22318", top: "#e08a1a", drape: "#c22318", trim: "#f0b030", mark: "#fff0b8", necklace: true },
  },
  goddess: {
    shape: "sari", size: 1.4, crown: true, many: true, hair: BLACK, style: "plait", face: { skin: "#e0a13c", tilak: "line", ring: true, wide: true, lips: "#b0170c" },
    cloth: { skin: "#e0a13c", skirt: "#9c0f1c", top: "#0f6b57", drape: "#e8891a", trim: "#ffc93c", mark: "#fff4c8", necklace: true },
  },
  bandit1: BANDIT, bandit2: BANDIT, bandit3: BANDIT,
  maya: {
    shape: "sari", hair: BLACK, style: "plait", face: { skin: FAIR, tilak: "dot", ring: true, wide: true },
    cloth: { skin: FAIR, skirt: "#a8216b", top: "#1f7a72", drape: "#a8216b", trim: "#ffc545", mark: "#fff0b8", necklace: true },
  },
  suitor1: SUITOR, suitor2: SUITOR, suitor3: SUITOR,
  father: {
    shape: "dhoti", size: 1.06, girth: 1.1, turban: "#e8e0cc", hair: "#cfc8ba", style: "short", face: { skin: SKIN, moustache: "thick", beard: "#d8d0c0", brows: "#d8d0c0" },
    cloth: { skin: SKIN, skirt: "#e9dfc6", top: "#3d5a80", trim: "#3d5a80", mark: "#f0b030" },
  },
  son: {
    shape: "dhoti", turban: "#e39a1c", hair: BLACK, style: "short", face: { skin: SKIN, moustache: "thin", tilak: "dot" },
    cloth: { skin: SKIN, skirt: "#f2e6c4", top: "#2c6e8f", trim: "#e39a1c", mark: "#8f1d12" },
  },
  mother: {
    shape: "sari", size: 0.88, hair: "#9a938c", style: "bun", face: { skin: FAIR, tilak: "dot", ring: true, brows: "#5a544e" },
    cloth: { skin: FAIR, skirt: "#4b2a7a", top: "#d9601a", drape: "#4b2a7a", trim: "#f0b030", mark: "#fff0b8", necklace: true },
  },
  daughter: {
    shape: "sari", size: 1.12, hair: BLACK, style: "plait", face: { skin: FAIR, tilak: "dot", ring: true, wide: true },
    cloth: { skin: FAIR, skirt: "#1c7d5c", top: "#c22318", drape: "#1c7d5c", trim: "#ffc545", mark: "#fff0b8", necklace: true },
  },
  child1: CHILD("#c22318"), child2: CHILD("#c22318"),
  tara: {
    shape: "sari", hair: BLACK, style: "bun", face: { skin: FAIR, tilak: "dot", ring: true, wide: true, lips: "#a81a14" },
    cloth: { skin: FAIR, skirt: "#a3121c", top: "#c98a1a", drape: "#a3121c", trim: "#ffc93c", mark: "#ffe9a8", necklace: true },
  },
  husband: {
    shape: "dhoti", size: 1.04, turban: "#b3202a", hair: BLACK, style: "short", face: { skin: SKIN, moustache: "thick", tilak: "line" },
    cloth: { skin: SKIN, skirt: "#f2e2b4", top: "#d8a53a", trim: "#b3202a", mark: "#fff0b8", necklace: true },
  },
  friend: {
    shape: "dhoti", girth: 0.92, hair: BLACK, style: "topknot", face: { skin: FAIR, moustache: "thin", tilak: "dot" },
    cloth: { skin: FAIR, skirt: "#dfe6e4", top: "#2f6f78", trim: "#2f6f78", mark: "#f0b030" },
  },
  yogi: {
    shape: "dhoti", size: 1.1, girth: 0.88, hair: "#6d655c", style: "topknot", face: { skin: DARK, moustache: "thick", beard: "#6d655c", brows: "#3a342e", tilak: "ash", wide: true },
    cloth: { skin: DARK, skirt: "#b4481a", top: DARK, trim: "#7a2a10", mark: "#2a1210", bare: true, thread: true },
  },
};

const faces = new Map<Look, Texture>();
/** The three suitors share one face, down to the last hair. */
function faceOf(look: Look) {
  if (!faces.has(look)) faces.set(look, faceTexture(look.face, look.shape === "sari"));
  return faces.get(look)!;
}

function crown(): Group {
  const g = new Group();
  g.add(mesh(new CylinderGeometry(0.235, 0.225, 0.07, 40, 1, true), GOLD, 0, 0.16));
  g.add(mesh(turned([[0.2, 0], [0.215, 0.07], [0.165, 0.17], [0.09, 0.24], [0.075, 0.27], [0.05, 0.31], [0.001, 0.4]]), GOLD, 0, 0.17));
  for (const y of [0.128, 0.193]) g.add(mesh(new TorusGeometry(0.234, 0.011, 8, 48).rotateX(Math.PI / 2), GOLD, 0, y));
  const ruby = new MeshPhysicalMaterial({ color: "#8f0a1c", roughness: 0.08, clearcoat: 1, emissive: "#2a0206" });
  const pearl = new MeshPhysicalMaterial({ color: "#efe6d4", roughness: 0.25, clearcoat: 0.8 });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    g.add(mesh(new SphereGeometry(i % 3 ? 0.012 : 0.02, 12, 8), i % 3 ? pearl : ruby, Math.sin(a) * 0.237, 0.16, Math.cos(a) * 0.237));
  }
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.33, tall = 1 - Math.abs(i) * 0.11, petal = mesh(new SphereGeometry(0.06, 14, 10).scale(0.7, 1.7 * tall, 0.16), GOLD, Math.sin(a) * 0.222, 0.2 + 0.075 * tall, Math.cos(a) * 0.222);
    petal.rotation.y = a;
    g.add(petal);
    if (!(i % 2)) g.add(mesh(new SphereGeometry(0.016, 12, 8), ruby, Math.sin(a) * 0.235, 0.27, Math.cos(a) * 0.235));
  }
  return g;
}

function turban(colour: string, s: Surfaces): Group {
  const g = new Group(), cloth = fabric(s, colour, { normalMap: bumps(s.weave, 18, 3) }), roll = dice(4);
  // One long cloth, wound round and round.
  for (let i = 0; i < 11; i++) {
    const t = i / 10, r = 0.228 * Math.cos(t * 1.15), y = 0.085 + t * 0.19, tilt = (i % 2 ? 0.2 : -0.17) + roll() * 0.08;
    // A little more than once round, so the ends overlap.
    const path = Array.from({ length: 28 }, (_, k) => {
      const a = (k / 25) * Math.PI * 2 + i, sag = Math.sin(a * 3 + i) * 0.006;
      return v(Math.sin(a) * (r + sag), y + Math.sin(a + i * 2) * tilt * 0.13, Math.cos(a) * (r + sag));
    });
    g.add(mesh(limb(path, u => 0.036 + 0.007 * Math.sin(u * 25 + i), { sides: 9, rings: 48, gnarl: 0.12, tile: 0.2 }), cloth));
  }
  g.add(mesh(new SphereGeometry(0.2, 24, 16).scale(1, 0.75, 1), cloth, 0, 0.13));
  return g;
}

function hair(look: Look, s: Surfaces): Group {
  const g = new Group();
  if (!look.hair || look.style === "bald") return g;
  const strands = new MeshStandardMaterial({ color: look.hair, map: s.hair.map, normalMap: s.hair.normalMap, normalScale: new Vector2(0.55, 0.55), roughness: 0.66 });
  g.add(mesh(HAIR[look.shape], strands));
  if (look.style === "bun") {
    const bun = mesh(new TorusGeometry(0.06, 0.056, 14, 28), strands, 0, 0.05, -0.29);
    bun.rotation.x = 0.2;
    const jasmine = new MeshStandardMaterial({ color: "#efe8d2", roughness: 0.7 });
    g.add(bun, mesh(new SphereGeometry(0.06, 16, 12), strands, 0, 0.05, -0.3));
    for (let i = 0; i < 20; i++) g.add(mesh(new SphereGeometry(0.0185, 8, 6).scale(1, 1, 0.8), jasmine, Math.sin(i * 0.314) * 0.122, 0.05 + Math.cos(i * 0.314) * 0.122, -0.275 + (i % 2) * 0.012));
  }
  if (look.style === "topknot") g.add(mesh(new SphereGeometry(0.078, 22, 16).scale(1, 0.9, 1), strands, 0, 0.3, -0.05), mesh(new TorusGeometry(0.046, 0.013, 8, 22).rotateX(Math.PI / 2), fabric(s, "#a01c10"), 0, 0.247, -0.05));
  if (look.style === "plait") {
    const down = (t: number) => v(Math.sin(t * 5) * 0.02, 0.02 - t * 0.84, -0.25 - Math.sin(t * 2.6) * 0.07);
    for (let k = 0; k < 3; k++) {
      const path = Array.from({ length: 34 }, (_, i) => {
        const t = i / 33, a = t * 27 + (k * Math.PI * 2) / 3;
        return down(t).add(v(Math.sin(a) * 0.03, 0, Math.cos(a) * 0.019).multiplyScalar(1 - t * 0.55));
      });
      g.add(mesh(limb(path, t => 0.028 * (1 - t * 0.6), { sides: 7, rings: 70, tile: 0.12 }), strands));
    }
    const marigold = new MeshStandardMaterial({ color: "#d9861a", roughness: 0.8 });
    for (let i = 0; i < 9; i++) g.add(mesh(new SphereGeometry(0.02, 8, 6), marigold, Math.sin(i * 0.7 - 2.8) * 0.13, 0.1 + Math.cos(i * 0.7 - 2.8) * 0.045, -0.245));
  }
  return g;
}

type Angles = { lean: number; sink: number; nod: number; left: [number, number]; right: [number, number]; flat?: boolean };
/** Arms are [forward, outward], in radians. */
const POSES: Record<Pose, Angles> = {
  stand: { lean: 0, sink: 0, nod: 0, left: [0.12, 0.2], right: [0.12, 0.2] },
  weep: { lean: 0.2, sink: 0.12, nod: 0.42, left: [2.25, -0.42], right: [2.25, -0.42] },
  pray: { lean: 0.08, sink: 0, nod: 0.16, left: [1.35, -0.42], right: [1.35, -0.42] },
  raise: { lean: -0.06, sink: 0, nod: -0.14, left: [2.6, 0.42], right: [2.6, 0.42] },
  bow: { lean: 0.42, sink: 0, nod: 0.3, left: [0.6, 0.1], right: [0.6, 0.1] },
  fallen: { lean: 0, sink: 0, nod: 0, left: [0.1, 0.5], right: [0.1, 0.5], flat: true },
  strike: { lean: 0.3, sink: 0, nod: 0.1, left: [0.4, 0.4], right: [1.25, -0.1] },
  point: { lean: 0.05, sink: 0, nod: 0, left: [0.1, 0.2], right: [1.5, 0.05] },
  offer: { lean: 0.04, sink: 0, nod: 0.05, left: [1.05, 0.12], right: [1.05, 0.12] },
  kneel: { lean: 0.16, sink: 0.42, nod: 0.3, left: [1.2, -0.3], right: [1.2, -0.3] },
};

const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
const turn = (from: number, to: number, rate: number, dt: number) => {
  const gap = ((((to - from) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return from + gap * (1 - Math.exp(-rate * dt));
};

/** One of the people in the tales: a sculpted figure in real cloth, like those in a stop-motion film. */
export class Doll {
  readonly root = new Group();
  readonly body = new Group();
  readonly head = new Group();
  readonly neck = new Object3D();
  readonly size: number;
  private arms: { left: Group; right: Group }[] = [];
  private feet: Group[] = [];
  private lids: { upper: Mesh; lower: Mesh }[] = [];
  private eyes: Mesh[] = [];
  private shut = 0;
  private own: MeshStandardMaterial[] = []; // what lights up when this one is pointed at
  private held: Partial<Record<Held | "club" | "sword", Object3D>> = {};
  private now: Angles = structuredClone(POSES.stand);
  private step = 0;
  private flat = 0;
  /** 0 is under the ground, 1 is standing on it. */
  presence = 0;
  target: { x: number; z: number; face: number; pose: Pose; here: boolean; holds?: Held } = { x: 0, z: 0, face: 0, pose: "stand", here: false };
  private seed = Math.random() * 10;

  constructor(readonly name: Name, private surfaces: Surfaces) {
    const look = LOOKS[name], s = surfaces, woman = look.shape === "sari", girth = look.girth ?? 1;
    this.size = look.size ?? 1;
    const mine = (material: MeshStandardMaterial) => {
      this.own.push(material);
      return material;
    };
    const sheen = sheenTexture(look.cloth);
    const cloth = mine(new MeshStandardMaterial({
      map: clothTexture(look.cloth), roughnessMap: sheen, metalnessMap: sheen, roughness: 1, metalness: 1, normalMap: look.cloth.bare ? bumps(s.skin, 5) : bumps(s.weave, 26), normalScale: new Vector2(1, 1).multiplyScalar(look.cloth.bare ? 0.4 : 0.2),
    }));
    const body = mesh(BODY[look.shape], cloth);
    body.scale.set(girth, 1, girth);
    this.body.add(body);
    this.neck.position.y = NECK + 0.155;
    this.body.add(this.neck);

    const skin = mine(new MeshStandardMaterial({ color: look.cloth.skin, roughness: 0.56, normalMap: bumps(s.skin, 2), normalScale: new Vector2(0.5, 0.5) }));
    const plain = mine(new MeshStandardMaterial({ color: look.cloth.skin, roughness: 0.56 })); // hands and feet
    const sleeve = look.cloth.bare ? skin : mine(fabric(s, look.cloth.top));
    this.feet = [1, -1].map(side => {
      const foot = new Group();
      foot.position.set(side * (woman ? 0.085 : 0.115), 0, 0.02);
      foot.rotation.y = side * 0.16;
      foot.add(mesh(FOOT, plain));
      if (woman) foot.add(mesh(new TorusGeometry(0.043, 0.008, 8, 22).rotateX(Math.PI / 2), GOLD, 0, 0.09, -0.004));
      this.body.add(foot);
      return foot;
    });

    for (const pair of look.many ? [0, 1] : [0]) {
      const make = (side: 1 | -1) => {
        const arm = new Group(), thick = (woman ? 0.047 : 0.055) * (girth > 1.1 ? 1.3 : 1);
        arm.position.set(side * 0.232 * girth, 1.175 - pair * 0.1, -pair * 0.06);
        const upper = (t: number) => thick * (1.12 - 0.22 * t + 0.13 * hill(t - 0.45, 0.25)), lower = (t: number) => thick * (0.92 + 0.12 * hill(t - 0.25, 0.25) - 0.4 * t);
        arm.add(mesh(limb(points([[0, 0.02, 0], [side * 0.03, -0.12, 0], [side * 0.036, -0.27, 0.01]]), upper, { sides: 16, rings: 14, tile: 0.35 }), skin));
        arm.add(mesh(limb(points([[side * 0.036, -0.25, 0.008], [side * 0.028, -0.36, 0.045], [0, -0.475, 0.1]]), lower, { sides: 16, rings: 12, tile: 0.35 }), skin));
        if (!look.cloth.bare) arm.add(mesh(limb(points([[0, 0.035, 0], [side * 0.03, -0.09, 0], [side * 0.036, -0.17, 0.002]]), t => upper(t * 0.6) * (1.13 + t * 0.1), { sides: 18, rings: 12, gnarl: 0.05, tile: 0.35 }), sleeve));
        const hand = mesh(HAND, plain, 0, -0.475, 0.1);
        hand.scale.set(-side * 1.05, 1.05, 1.05);
        hand.rotation.set(-0.42, side * 0.9, 0);
        arm.add(hand);
        for (let i = 0; i < (woman ? 4 : 1); i++) {
          const bangle = mesh(new TorusGeometry(thick * 0.76 + i * 0.001, 0.0065, 8, 26), i % 2 ? sleeve : GOLD, side * 0.006, -0.445 + i * 0.017, 0.086 - i * 0.008);
          bangle.rotation.x = Math.PI / 2 - 0.45;
          arm.add(bangle);
        }
        arm.add(mesh(new SphereGeometry(thick * 1.22, 18, 14), sleeve));
        this.body.add(arm);
        return arm;
      };
      this.arms.push({ left: make(1), right: make(-1) });
    }
    if (look.cloth.necklace) {
      // Each bead rests on the chest, wherever that is.
      const bead = new SphereGeometry(0.012, 10, 8), outline = OUTLINE[look.shape];
      const radius = (y: number) => {
        const i = outline.findIndex(([, top]) => top >= y), [r0, y0] = outline[i - 1], [r1, y1] = outline[i];
        return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
      };
      for (const [low, count] of [[1.2, 25], [1.12, 33]]) for (let i = 0; i < count; i++) {
        const a = (i / (count - 1) - 0.5) * 2.7, y = 1.295 - (1.295 - low) * Math.max(0, Math.cos(a * 1.1)) ** 1.6, r = radius(y) + 0.014;
        this.body.add(mesh(bead, GOLD, Math.sin(a) * r * 1.03 * girth, y, Math.cos(a) * (r * flatten(y) + 0.004) * girth));
      }
    }

    this.head.add(mesh(HEAD[woman ? "woman" : "man"], mine(new MeshStandardMaterial({ map: faceOf(look), roughness: 0.55, normalMap: bumps(s.skin, 4, 2), normalScale: new Vector2(0.45, 0.45) }))));
    this.makeEyes(look);
    for (const side of [1, -1]) {
      const ear = mesh(new SphereGeometry(0.052, 18, 14).scale(0.38, 1, 0.66), skin, side * 0.224, -0.015, -0.012);
      ear.rotation.set(0.1, side * -0.35, side * -0.12);
      this.head.add(ear, mesh(new TorusGeometry(0.03, 0.0085, 8, 20).scale(0.6, 1, 0.8), skin, side * 0.238, -0.008, -0.004));
      if (woman) this.head.add(mesh(new SphereGeometry(0.017, 12, 8), GOLD, side * 0.236, -0.072, 0.004), mesh(new ConeGeometry(0.024, 0.05, 14, 1, true), GOLD, side * 0.236, -0.108, 0.004));
    }
    if (look.face.ring) {
      const ring = mesh(new TorusGeometry(0.0145, 0.0026, 8, 22), GOLD, 0.031, -0.098, 0.262);
      ring.rotation.y = 0.7;
      this.head.add(ring);
    }
    this.head.add(hair(look, s));
    if (look.crown) this.head.add(crown());
    if (look.turban) this.head.add(turban(look.turban, s));
    this.addBeard(look);
    this.head.scale.setScalar(this.size * 0.86);

    this.equip(look);
    this.root.add(this.body);
    this.root.visible = this.head.visible = false;
  }

  /** Real eyeballs, with lids that close over them. */
  private makeEyes(look: Look) {
    const white = new MeshPhysicalMaterial({ map: eyeTexture(look.many ? "#c98a1e" : "#6a3a1a"), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06 });
    const lid = new MeshStandardMaterial({ color: new Color(look.face.skin).multiplyScalar(0.72), roughness: 0.55, side: 2 }), lash = new MeshStandardMaterial({ color: "#0c0605", roughness: 0.7 });
    this.own.push(lid);
    const big = look.face.wide ? 1.1 : 1, r = 0.047 * big, half = new SphereGeometry(r * 1.09, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const side of [1, -1]) {
      const socket = new Group();
      socket.position.set(side * EYE.x * 0.23, EYE.y * 0.27, 0.166 - (big - 1) * 0.05);
      socket.rotation.y = side * 0.12;
      const ball = mesh(new SphereGeometry(r, 32, 24), white), upper = mesh(half, lid), lower = mesh(half, lid);
      upper.add(mesh(new TorusGeometry(r * 1.1, look.shape === "sari" ? 0.0052 : 0.0034, 6, 30, Math.PI).rotateX(Math.PI / 2), lash));
      lower.scale.y = -1;
      socket.add(ball, upper, lower);
      this.head.add(socket);
      this.eyes.push(ball);
      this.lids.push({ upper, lower });
    }
  }

  private addBeard({ face, hair: colour, shape }: Look) {
    if (shape === "sari" || face.mask) return;
    const material = () => new MeshStandardMaterial({ color: face.beard ?? colour ?? "#120a08", roughness: 0.6 });
    if (face.moustache) {
      const thick = face.moustache === "thick" ? 1 : 0.55;
      const curl: Path[] = [1, -1].flatMap(side => [0, 1, 2].map(i => [
        [side * 0.006, -0.112 - i * 0.004, 0.245], [side * 0.045, -0.124 - i * 0.003, 0.233], [side * 0.088, -0.118 + i * 0.004 * thick, 0.2], [side * 0.118, -0.088 + (thick - 1) * 0.03, 0.172],
      ] as Path));
      this.head.add(mesh(locks(curl, 0.0085 * thick, 5, 0.007 * thick), material()));
    }
    if (face.beard) {
      const falls: Path[] = Array.from({ length: 34 }, (_, i) => {
        // From under the lip round to the ears, drawing to a point.
        const a = ((i % 17) / 16 - 0.5) * 2.7, row = i < 17 ? 0 : 1, x = Math.sin(a) * (0.185 - row * 0.05), z = Math.cos(a) * (0.165 - row * 0.03) + 0.025, y = -0.185 - row * 0.03 + Math.abs(a) * 0.075, long = 0.05 + 0.25 * Math.cos(a * 0.9) ** 3;
        return [[x, y, z], [x * 1.02, y - long * 0.3, z + 0.02], [x * 0.72, y - long * 0.72, z + 0.028], [x * 0.2, y - long * 1.1, z * 0.9 + 0.03]];
      });
      this.head.add(mesh(locks(falls, 0.0075, 13, 0.024, 7), material()));
    }
  }

  private equip(look: Look) {
    const [{ left, right }] = this.arms, s = this.surfaces;
    const hold = (key: Held | "club" | "sword", thing: Object3D, arm: Group) => {
      thing.position.add(new Vector3(0, -0.54, 0.14));
      arm.add(thing);
      this.held[key] = thing;
    };
    if (this.name.startsWith("bandit")) {
      const wood = new MeshStandardMaterial({ map: s.bark.map, normalMap: s.bark.normalMap, color: "#d8c0a8", roughness: 0.9 });
      const club = mesh(limb(points([[0, 0, -0.18], [0.01, 0.01, 0.2], [0, 0, 0.56]]), t => 0.026 + 0.05 * t * t, { sides: 14, rings: 16, gnarl: 0.12, tile: 0.3 }), wood);
      hold("club", club, right);
    }
    if (this.name === "king") {
      const sword = new Group();
      const steel = new MeshStandardMaterial({ color: "#b9c2ca", roughness: 0.24, metalness: 1 });
      // A curved talwar.
      const blade = mesh(limb(points([[0, 0, 0.06], [0, -0.02, 0.4], [0, 0.05, 0.72], [0, 0.15, 0.92]]), t => 0.03 * (1 - t ** 5), { sides: 4, rings: 26 }).scale(0.22, 1, 1), steel);
      sword.add(blade, mesh(new CylinderGeometry(0.014, 0.014, 0.15, 12).rotateX(Math.PI / 2), GOLD, 0, 0, -0.02), mesh(new SphereGeometry(0.038, 16, 10).scale(1, 1, 0.35), GOLD, 0, 0, -0.1), mesh(new SphereGeometry(0.06, 16, 8).scale(0.5, 1, 0.2), GOLD, 0, 0, 0.06));
      sword.rotation.x = 0.95;
      hold("sword", sword, right);
    }
    if (this.name === "goddess") {
      const halo = new Group();
      halo.add(mesh(new TorusGeometry(0.42, 0.016, 10, 64), GOLD), mesh(new TorusGeometry(0.385, 0.007, 8, 64), GOLD));
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2, long = i % 2 ? 0.1 : 0.19, ray = mesh(new ConeGeometry(0.02, long, 8).scale(1, 1, 0.4), GOLD, Math.sin(a) * (0.43 + long / 2), Math.cos(a) * (0.43 + long / 2));
        ray.rotation.z = -a;
        halo.add(ray);
      }
      halo.position.set(0, 0.05, -0.17);
      this.head.add(halo);
    }
    if (look === SUITOR) {
      const clay = new MeshStandardMaterial({ color: "#8f4322", roughness: 0.9, normalMap: s.stone.normalMap }), red = fabric(s, "#8f1c12"), paper = new MeshStandardMaterial({ color: "#c4a56c", roughness: 0.85, normalMap: s.skin.normalMap });
      const pot = mesh(turned([[0.001, 0], [0.08, 0.01], [0.13, 0.1], [0.07, 0.2], [0.09, 0.24]]), clay, 0, -0.02, 0.06);
      const bones = new Group();
      bones.add(mesh(sculpt(0.13, [1, 0.85, 1], [], 0, 0.04), red), mesh(new ConeGeometry(0.06, 0.13, 16), red, 0, 0.14));
      const book = new Group();
      for (let i = 0; i < 7; i++) book.add(mesh(new CylinderGeometry(0.02, 0.02, 0.4, 4).rotateZ(Math.PI / 2).scale(1, 0.3, 2.6), paper, (i % 3) * 0.006, i * 0.014));
      hold("pot", pot, left);
      hold("bones", bones, left);
      hold("book", book, left);
    }
  }

  get moving() {
    return Math.hypot(this.target.x - this.root.position.x, this.target.z - this.root.position.z) > 0.04;
  }

  /** Puts it straight where it should be, for a cut to another place. */
  place() {
    const { x, z, face, here } = this.target;
    this.root.position.set(x, this.root.position.y, z);
    this.root.rotation.y = face;
    this.presence = here ? 1 : 0;
  }

  update(dt: number, time: number, treading: boolean) {
    const { target, root } = this;
    this.presence = damp(this.presence, target.here ? 1 : 0, target.here ? 4.5 : 6, dt);
    root.visible = this.presence > 0.02;
    if (!root.visible) return;

    const dx = target.x - root.position.x, dz = target.z - root.position.z, gap = Math.hypot(dx, dz);
    const walking = treading || gap > 0.04;
    if (gap > 0.001) {
      const stride = Math.min(gap, Math.max(1.5, gap * 1.6) * dt);
      root.position.x += (dx / gap) * stride;
      root.position.z += (dz / gap) * stride;
    }
    root.rotation.y = turn(root.rotation.y, gap > 0.25 ? Math.atan2(dx, dz) : target.face, 7, dt);

    const pose = POSES[target.pose], now = this.now;
    for (const key of ["lean", "sink", "nod"] as const) now[key] = damp(now[key], pose[key], 5, dt);
    for (const key of ["left", "right"] as const) for (const i of [0, 1] as const) now[key][i] = damp(now[key][i], pose[key][i], 6, dt);
    this.flat = damp(this.flat, pose.flat ? 1 : 0, 5, dt);

    this.step += dt * (walking ? 9.5 : 0);
    const rock = walking ? 1 : 0, breath = Math.sin(time * 1.7 + this.seed);
    this.body.rotation.set(now.lean + breath * 0.008 - this.flat * 1.42, 0, damp(this.body.rotation.z, Math.sin(this.step) * 0.055 * rock, 14, dt));
    this.body.scale.setScalar(this.size);
    root.position.y = (this.presence - 1) * 2.4 * this.size - now.sink * this.size + Math.abs(Math.cos(this.step)) * 0.03 * rock + this.flat * 0.3;
    this.feet.forEach((foot, i) => {
      const way = i ? -1 : 1;
      foot.position.z = damp(foot.position.z, 0.02 + Math.sin(this.step) * 0.17 * way * rock, 20, dt);
      foot.position.y = damp(foot.position.y, Math.max(0, Math.cos(this.step) * way) * 0.07 * rock, 20, dt);
    });

    this.arms.forEach(({ left, right }, pair) => {
      const up = pair * 0.85, swing = Math.sin(this.step) * 0.25 * rock, sob = target.pose === "weep" ? Math.sin(time * 9) * 0.025 : 0;
      left.rotation.set(-(now.left[0] + up + swing + sob), 0, now.left[1] + pair * 0.5);
      right.rotation.set(-(now.right[0] + up - swing + sob), 0, -now.right[1] - pair * 0.5);
    });
    for (const [key, thing] of Object.entries(this.held)) if (key !== "club" && key !== "sword") thing.visible = key === target.holds;
    this.neck.rotation.x = now.nod - this.flat * 0.1 + breath * 0.012;
    const blink = Math.sin(time * 0.9 + this.seed * 3) > 0.985;
    this.shut = damp(this.shut, target.pose === "fallen" || blink ? 1 : target.pose === "weep" ? 0.75 : target.pose === "bow" || target.pose === "pray" ? 0.4 : 0, 22, dt);
    for (const { upper, lower } of this.lids) {
      upper.rotation.x = -0.35 + this.shut * 0.65;
      lower.rotation.x = 0.4 - this.shut * 0.1;
    }
    // Small darting looks, as living eyes make.
    const glance = Math.sin(Math.floor(time * 0.7 + this.seed) * 12.9) * 0.16;
    for (const eye of this.eyes) eye.rotation.y = damp(eye.rotation.y, glance, 16, dt);
  }

  /** Lights up the one the player is pointing at, or the one speaking. */
  glow(amount: number) {
    for (const material of this.own) material.emissive.setRGB(0.2 * amount, 0.075 * amount, 0.012 * amount);
  }
}
export { damp, turn, GOLD };
