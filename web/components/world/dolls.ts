import {
  CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  Object3D, SphereGeometry, SplineCurve, TorusGeometry, TubeGeometry, Vector2, Vector3, type BufferGeometry, type Material, type Texture,
} from "three";
import type { Doll as Name, Held, Pose } from "../../lib/staging";
import { clothTexture, faceTexture, type Cloth, type Face } from "./paint";

/** Lacquered wood, so torchlight runs along every curve. */
export const lacquer = (colour: string, map?: Texture) =>
  new MeshPhysicalMaterial({ color: map ? "#ffffff" : colour, ...(map && { map }), roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.28 });
const GOLD = new MeshStandardMaterial({ color: "#f0a92c", roughness: 0.36, metalness: 0.8, emissive: "#2a1400" });

export function mesh(geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
export const tube = (path: [number, number, number][], radius: number, material: Material, sides = 8) =>
  mesh(new TubeGeometry(new CatmullRomCurve3(path.map(p => new Vector3(...p))), 16, radius, sides), material);

function turned(profile: [r: number, y: number][]): LatheGeometry {
  const curve = new SplineCurve(profile.map(([r, y]) => new Vector2(r, y)));
  return new LatheGeometry(curve.getSpacedPoints(44), 40);
}
const NECK = 1.36;
const PROFILES = {
  sari: turned([[0.001, 0], [0.42, 0], [0.43, 0.06], [0.4, 0.1], [0.38, 0.3], [0.29, 0.62], [0.195, 0.86], [0.235, 1.02], [0.225, 1.16], [0.17, 1.26], [0.085, 1.31], [0.075, NECK + 0.04]]),
  dhoti: turned([[0.001, 0], [0.38, 0], [0.39, 0.06], [0.35, 0.1], [0.33, 0.35], [0.28, 0.66], [0.22, 0.86], [0.255, 1.04], [0.265, 1.17], [0.19, 1.27], [0.09, 1.31], [0.08, NECK + 0.04]]),
};
const HEAD = new SphereGeometry(0.25, 40, 28);
const HAND = new SphereGeometry(0.062, 14, 10);
const NOSE = new ConeGeometry(0.03, 0.085, 10);
const EAR = new SphereGeometry(0.045, 12, 8);

type Look = {
  cloth: Cloth; face: Face; shape: keyof typeof PROFILES; size?: number; girth?: number;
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
};

const heads = new Map<Look, { open: Texture; shut: Texture }>();
function facesOf(look: Look) {
  if (!heads.has(look)) heads.set(look, { open: faceTexture(look.face), shut: faceTexture(look.face, true) });
  return heads.get(look)!;
}

function crown(): Group {
  const g = new Group();
  g.add(mesh(new CylinderGeometry(0.235, 0.225, 0.09, 28), GOLD, 0, 0.17));
  g.add(mesh(turned([[0.2, 0], [0.215, 0.08], [0.15, 0.2], [0.06, 0.3], [0.05, 0.34], [0.001, 0.42]]), GOLD, 0, 0.18));
  const ruby = lacquer("#d0142a");
  g.add(mesh(new SphereGeometry(0.036, 12, 10), ruby, 0, 0.24, 0.215));
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.5;
    const petal = mesh(new ConeGeometry(0.05, 0.16, 10), GOLD, Math.sin(a) * 0.215, 0.27, Math.cos(a) * 0.215);
    if (i) g.add(petal);
  }
  return g;
}

function turban(colour: string): Group {
  const g = new Group();
  const cloth = lacquer(colour);
  [[0.215, 0.075, 0.1], [0.185, 0.075, 0.18], [0.12, 0.07, 0.245]].forEach(([r, thick, y], i) => {
    const wrap = mesh(new TorusGeometry(r, thick, 14, 36), cloth, 0, y);
    wrap.rotation.set(Math.PI / 2 + (i % 2 ? 0.14 : -0.12), i % 2 ? 0.1 : -0.08, 0);
    g.add(wrap);
  });
  g.add(mesh(new SphereGeometry(0.15, 20, 14), cloth, 0, 0.2));
  g.add(mesh(new SphereGeometry(0.035, 10, 8), GOLD, 0, 0.17, 0.27));
  return g;
}

function hair(look: Look): Group {
  const g = new Group();
  if (!look.hair || look.style === "bald") return g;
  const black = new MeshPhysicalMaterial({ color: look.hair, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.4 });
  const cap = mesh(new SphereGeometry(0.262, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.52), black, 0, 0.018, -0.022);
  cap.rotation.x = -0.42;
  g.add(cap);
  if (look.style === "bun") {
    g.add(mesh(new SphereGeometry(0.125, 20, 14), black, 0, 0.05, -0.28));
    const flowers = mesh(new TorusGeometry(0.12, 0.028, 8, 22), lacquer("#fff3d6"), 0, 0.05, -0.27);
    g.add(flowers);
  }
  if (look.style === "topknot") g.add(mesh(new SphereGeometry(0.085, 18, 12), black, 0, 0.285, -0.05), mesh(new TorusGeometry(0.052, 0.018, 8, 18).rotateX(Math.PI / 2), lacquer("#c22318"), 0, 0.232, -0.05));
  if (look.style === "plait") {
    g.add(tube([[0, 0.02, -0.24], [0.02, -0.2, -0.32], [-0.02, -0.5, -0.27], [0.01, -0.78, -0.33]], 0.05, black));
    for (const y of [-0.12, -0.38, -0.64]) g.add(mesh(new SphereGeometry(0.056, 10, 8), lacquer("#ffb52e"), 0, y, -0.305));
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

/** A wooden doll on a round stand. It walks the way a child walks a toy: rocking from side to side. */
export class Doll {
  readonly root = new Group();
  readonly body = new Group();
  readonly head = new Group();
  readonly neck = new Object3D();
  readonly size: number;
  private arms: { left: Group; right: Group }[] = [];
  private face: MeshPhysicalMaterial;
  private faces: { open: Texture; shut: Texture };
  private held: Partial<Record<Held | "club" | "sword", Object3D>> = {};
  private now: Angles = structuredClone(POSES.stand);
  private step = 0;
  private flat = 0;
  /** 0 is under the ground, 1 is standing on it. */
  presence = 0;
  target: { x: number; z: number; face: number; pose: Pose; here: boolean; holds?: Held } = { x: 0, z: 0, face: 0, pose: "stand", here: false };
  private seed = Math.random() * 10;

  constructor(readonly name: Name) {
    const look = LOOKS[name];
    this.size = look.size ?? 1;
    const girth = look.girth ?? 1;
    const wood = mesh(PROFILES[look.shape], lacquer("#fff", clothTexture(look.cloth)));
    wood.rotation.y = Math.PI;
    wood.scale.set(girth, 1, girth * 0.88);
    wood.receiveShadow = true;
    this.body.add(wood);
    this.neck.position.y = NECK + 0.2;
    this.body.add(this.neck);

    const skin = lacquer(look.cloth.skin), sleeve = look.cloth.bare ? skin : lacquer(look.cloth.top);
    const pairs = look.many ? [0, 1] : [0];
    for (const pair of pairs) {
      const make = (side: 1 | -1) => {
        const arm = new Group();
        arm.position.set(side * 0.235 * girth, 1.17 - pair * 0.1, -pair * 0.06);
        const thick = 0.054 * (girth > 1.1 ? 1.35 : 1);
        arm.add(tube([[0, 0.02, 0], [side * 0.05, -0.12, 0], [side * 0.045, -0.24, 0.02]], thick * 1.18, sleeve));
        arm.add(tube([[side * 0.045, -0.22, 0.015], [side * 0.03, -0.36, 0.05], [0, -0.47, 0.1]], thick * 0.92, skin));
        arm.add(mesh(HAND, skin, 0, -0.5, 0.115));
        const bangle = mesh(new TorusGeometry(thick * 1.12, 0.016, 8, 18), GOLD, side * 0.008, -0.42, 0.082);
        bangle.rotation.x = Math.PI / 2 - 0.4;
        arm.add(bangle, mesh(new SphereGeometry(thick * 1.3, 14, 10), sleeve));
        this.body.add(arm);
        return arm;
      };
      this.arms.push({ left: make(1), right: make(-1) });
    }

    this.faces = facesOf(look);
    this.face = lacquer("#fff", this.faces.open);
    const skull = mesh(HEAD, this.face);
    skull.scale.set(0.94, 1.08, 0.96);
    const nose = mesh(NOSE, skin, 0, -0.03, 0.245);
    nose.rotation.x = -0.35;
    this.head.add(skull, nose, mesh(EAR, skin, 0.235, -0.01), mesh(EAR, skin, -0.235, -0.01), hair(look));
    if (look.shape === "sari") for (const side of [1, -1]) this.head.add(mesh(new SphereGeometry(0.032, 10, 8), GOLD, side * 0.245, -0.075, 0.02));
    if (look.crown) this.head.add(crown());
    if (look.turban) this.head.add(turban(look.turban));
    if (look.face.beard) {
      const beard = mesh(new ConeGeometry(0.13, 0.26, 16), lacquer(look.face.beard), 0, -0.3, 0.12);
      beard.rotation.x = Math.PI - 0.25;
      this.head.add(beard);
    }
    this.head.scale.setScalar(this.size);

    this.equip(look);
    this.root.add(this.body);
    this.root.visible = this.head.visible = false;
  }

  private equip(look: Look) {
    const [{ left, right }] = this.arms;
    const hold = (key: Held | "club" | "sword", thing: Object3D, arm: Group) => {
      thing.position.add(new Vector3(0, -0.52, 0.13));
      arm.add(thing);
      this.held[key] = thing;
    };
    if (this.name.startsWith("bandit")) {
      const club = mesh(new CylinderGeometry(0.075, 0.03, 0.7, 12), lacquer("#4a2412"), 0, 0, 0.2);
      club.rotation.x = Math.PI / 2;
      hold("club", club, right);
    }
    if (this.name === "king") {
      const sword = new Group();
      const steel = new MeshStandardMaterial({ color: "#cfd8e0", roughness: 0.2, metalness: 1 });
      const blade = mesh(new CylinderGeometry(0.012, 0.045, 0.85, 4).scale(1, 1, 0.3), steel, 0, 0, 0.5);
      blade.rotation.x = Math.PI / 2;
      sword.add(blade, mesh(new TorusGeometry(0.07, 0.016, 8, 18), GOLD, 0, 0, 0.05));
      hold("sword", sword, right);
    }
    if (this.name === "goddess") {
      const halo = new Group();
      halo.add(mesh(new TorusGeometry(0.42, 0.022, 10, 48), GOLD));
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2, ray = mesh(new ConeGeometry(0.03, 0.17, 8), GOLD, Math.sin(a) * 0.52, Math.cos(a) * 0.52);
        ray.rotation.z = -a;
        halo.add(ray);
      }
      halo.position.set(0, 0.05, -0.17);
      this.head.add(halo);
    }
    if (look === SUITOR) {
      const clay = lacquer("#a2451f"), red = lacquer("#b3261a"), paper = lacquer("#e2c98f");
      const pot = mesh(turned([[0.001, 0], [0.08, 0.01], [0.13, 0.1], [0.07, 0.2], [0.09, 0.24]]), clay, 0, -0.02, 0.06);
      const bones = new Group();
      bones.add(mesh(new SphereGeometry(0.13, 18, 14).scale(1, 0.85, 1), red), mesh(new ConeGeometry(0.06, 0.13, 12), red, 0, 0.14));
      const book = new Group();
      for (let i = 0; i < 5; i++) book.add(mesh(new CylinderGeometry(0.02, 0.02, 0.4, 4).rotateZ(Math.PI / 2).scale(1, 0.5, 2.6), paper, 0, i * 0.022));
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

    this.step += dt * (walking ? 11 : 0);
    const rock = walking ? 1 : 0, breath = Math.sin(time * 1.7 + this.seed);
    this.body.rotation.set(now.lean + breath * 0.008 - this.flat * 1.42, 0, damp(this.body.rotation.z, Math.sin(this.step) * 0.11 * rock, 14, dt));
    this.body.scale.setScalar(this.size);
    root.position.y = (this.presence - 1) * 2.4 * this.size - now.sink * this.size + Math.abs(Math.sin(this.step)) * 0.07 * rock + this.flat * 0.34;

    this.arms.forEach(({ left, right }, pair) => {
      const up = pair * 0.85, swing = Math.sin(this.step) * 0.25 * rock, sob = target.pose === "weep" ? Math.sin(time * 9) * 0.025 : 0;
      left.rotation.set(-(now.left[0] + up + swing + sob), 0, now.left[1] + pair * 0.5);
      right.rotation.set(-(now.right[0] + up - swing + sob), 0, -now.right[1] - pair * 0.5);
    });
    for (const [key, thing] of Object.entries(this.held)) if (key !== "club" && key !== "sword") thing.visible = key === target.holds;
    this.neck.rotation.x = now.nod - this.flat * 0.1 + breath * 0.012;
    const shut = target.pose === "fallen" || target.pose === "weep" || (Math.sin(time * 0.9 + this.seed * 3) > 0.985);
    this.face.map = shut ? this.faces.shut : this.faces.open;
  }

  /** Lights up the doll the player is pointing at, or the one speaking. */
  glow(amount: number) {
    this.face.emissive ??= new Color();
    this.body.traverse(o => {
      if (o instanceof Mesh && o.material instanceof MeshPhysicalMaterial) o.material.emissive.setRGB(0.32 * amount, 0.12 * amount, 0.02 * amount);
    });
    this.face.emissive.setRGB(0.32 * amount, 0.12 * amount, 0.02 * amount);
  }
}
export { damp, turn, GOLD };
