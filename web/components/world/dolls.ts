import {
  ConeGeometry, CylinderGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, SphereGeometry, TorusGeometry, Vector2, Vector3, type BufferGeometry, type Texture,
} from "three";
import type { Doll as Name, Held, Pose } from "../../lib/staging";
import { belt, hem, inside, once, sash, skirt, top, woven, type Top } from "./cloth";
import { LOOKS, SUITOR, type Look } from "./looks";
import { clothTexture, eyeTexture, sheenTexture, type Cloth } from "./paint";
import { skinColour, type Move, type People, type Shape } from "./people";
import { damp, Person, turn, type Reach, type Side } from "./person";
import { dice, limb, mesh, points, sculpt, v, type Path } from "./shape";
import { GOLD, group, joined, lacquer, locks, tube, turned } from "./stuff";
import { bumps, fabric, type Surfaces } from "./surfaces";

export { damp, GOLD, lacquer, locks, mesh, tube, turn };

const MOVES: Move[] = ["open", "part", "round", "wide", "smile", "sad", "blink", "frown", "worry"];
const FEMALE: Shape[] = ["woman", "crone"], AGED: Shape[] = ["elder", "gaunt", "crone"];
const TOPS: Record<"shirt" | "blouse", Omit<Top, "bottom">> = {
  shirt: { sleeve: 0.98, neck: 0.088, dip: 0, thick: 0.0085 },
  blouse: { sleeve: 0.62, neck: 0.1, dip: 0.03, thick: 0.004 },
};

/** Finds the skin in front of the face, so marks and hair can lie on it. x and y are measured from between the eyes. */
function onFace(people: People, shape: Shape) {
  const { eye } = people.person(shape);
  return (x: number, y: number, off = 0): Vector3 => {
    const hit = people.touch(shape, ["head"], v(x, eye[1] + y, 0), v(0, 0, 1));
    return hit ? hit.at.addScaledVector(hit.normal, off) : v(x, eye[1] + y, eye[2]);
  };
}
/** The same, from any direction round the head. */
function roundHead(people: People, shape: Shape) {
  const { eye } = people.person(shape);
  return (angle: number, y: number, off = 0): Vector3 => {
    const hit = people.touch(shape, ["head"], v(0, eye[1] + y, 0.03), v(Math.sin(angle), 0, Math.cos(angle)));
    return hit ? hit.at.addScaledVector(hit.normal, off) : v(Math.sin(angle) * 0.08, eye[1] + y, 0.03 + Math.cos(angle) * 0.08);
  };
}

function crown(): Group {
  const g = new Group(), ruby = new MeshPhysicalMaterial({ color: "#8f0a1c", roughness: 0.08, clearcoat: 1, emissive: "#2a0206" }), pearl = new MeshPhysicalMaterial({ color: "#efe6d4", roughness: 0.25, clearcoat: 0.8 });
  const gold: BufferGeometry[] = [new CylinderGeometry(0.235, 0.225, 0.07, 40, 1, true).translate(0, 0.16, 0), turned([[0.2, 0], [0.215, 0.07], [0.165, 0.17], [0.09, 0.24], [0.075, 0.27], [0.05, 0.31], [0.001, 0.4]]).translate(0, 0.17, 0)];
  for (const y of [0.128, 0.193]) gold.push(new TorusGeometry(0.234, 0.011, 8, 48).rotateX(Math.PI / 2).translate(0, y, 0));
  const red: BufferGeometry[] = [], white: BufferGeometry[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    (i % 3 ? white : red).push(new SphereGeometry(i % 3 ? 0.012 : 0.02, 12, 8).translate(Math.sin(a) * 0.237, 0.16, Math.cos(a) * 0.237));
  }
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.33, tall = 1 - Math.abs(i) * 0.11;
    gold.push(new SphereGeometry(0.06, 14, 10).scale(0.7, 1.7 * tall, 0.16).rotateY(a).translate(Math.sin(a) * 0.222, 0.2 + 0.075 * tall, Math.cos(a) * 0.222));
    if (!(i % 2)) red.push(new SphereGeometry(0.016, 12, 8).translate(Math.sin(a) * 0.235, 0.27, Math.cos(a) * 0.235));
  }
  g.add(mesh(joined(gold), GOLD), mesh(joined(red), ruby), mesh(joined(white), pearl));
  return g;
}

/** One long cloth, wound round and round. */
function turban(colour: string, s: Surfaces): Group {
  const cloth = fabric(s, colour, { normalMap: bumps(s.weave, 18, 3) }), roll = dice(4);
  const winds = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10, r = 0.222 * Math.cos(t * 1.15), y = 0.085 + t * 0.19, tilt = (i % 2 ? 0.2 : -0.17) + roll() * 0.08;
    // A little more than once round, so the ends overlap.
    const path = Array.from({ length: 28 }, (_, k) => {
      const a = (k / 25) * Math.PI * 2 + i, sag = Math.sin(a * 3 + i) * 0.006;
      return v(Math.sin(a) * (r + sag), y + Math.sin(a + i * 2) * tilt * 0.13, Math.cos(a) * (r + sag));
    });
    return limb(path, u => 0.036 + 0.007 * Math.sin(u * 25 + i), { sides: 8, rings: 34, gnarl: 0.12, tile: 0.2 });
  });
  return group(mesh(joined([...winds, new SphereGeometry(0.2, 24, 16).scale(1, 0.75, 1).translate(0, 0.13, 0)]), cloth));
}

type HandName = keyof typeof HANDS;
type Angles = {
  lean: number; sink: number; kneel: number; nod: number; flat: number; left: HandName; right: HandName;
  /** What the face does. */ sad: number; frown: number; worry: number; shut: number; mouth: number;
};
const hand = (at: Path[number], elbow: Path[number], fingers: Path[number], palm: Path[number], middle?: number): Reach => ({ at: v(...at), elbow: v(...elbow), fingers: v(...fingers), palm: v(...palm), middle });
const HANDS = {
  down: hand([0.14, -0.95, 0.12], [0.35, 0, -1], [-0.06, -1, 0.16], [-1, 0, 0.15]),
  palms: hand([0, -0.34, 0.55], [1, -0.55, 0], [-0.12, 1, 0.42], [-1, 0, 0], 0.034),
  face: hand([0, 0.2, 0.5], [0.55, -1, 0.1], [-0.3, 1, -0.12], [-0.25, 0.05, -1], 0.062),
  high: hand([0.42, 0.82, 0.3], [1, 0, -0.35], [0.12, 1, 0.1], [-0.1, -0.1, 1]),
  give: hand([0, -0.4, 0.74], [0.3, -1, -0.2], [-0.12, 0.12, 1], [-0.25, 1, 0.1], 0.15),
  out: hand([-0.05, 0.02, 0.98], [0.3, -1, 0], [-0.1, 0.02, 1], [-0.3, -1, 0]),
  laid: hand([0.4, -0.9, 0.02], [1, 0, -0.4], [0.2, -1, 0.05], [-0.3, 0, 1]),
  guard: hand([0.16, -0.78, 0.42], [0.5, -0.2, -1], [-0.1, -0.45, 1], [-1, -0.15, -0.1]),
  over: hand([0.12, 0.62, 0.45], [1, 0.1, -0.2], [0.05, 0.75, -0.6], [-0.9, 0, 0.3]),
  chop: hand([-0.2, 0, 0.95], [0.8, -0.6, 0], [-0.1, 0.1, 1], [-1, 0, 0]),
  under: hand([0, -0.5, 0.52], [0.6, -1, -0.3], [-0.8, 0.05, 0.8], [-0.1, 1, 0.1], 0.1),
};
const CALM = { lean: 0, sink: 0, kneel: 0, nod: 0, flat: 0, sad: 0, frown: 0, worry: 0, shut: 0, mouth: 0 };
const POSES: Record<Pose, Angles> = {
  stand: { ...CALM, left: "down", right: "down" },
  weep: { ...CALM, lean: 0.16, sink: 0.32, nod: 0.3, left: "face", right: "face", sad: 1, worry: 1, shut: 0.8, mouth: 0.25 },
  pray: { ...CALM, lean: 0.06, nod: 0.14, left: "palms", right: "palms", shut: 0.35, worry: 0.3 },
  raise: { ...CALM, lean: -0.05, nod: -0.12, left: "high", right: "high", worry: 0.6, mouth: 0.4 },
  bow: { ...CALM, lean: 0.5, nod: 0.22, left: "palms", right: "palms", shut: 0.45 },
  fallen: { ...CALM, flat: 1, left: "laid", right: "laid", shut: 1 },
  strike: { ...CALM, lean: 0.22, sink: 0.3, nod: 0, left: "guard", right: "chop", frown: 1, mouth: 0.45 },
  point: { ...CALM, lean: 0.04, left: "down", right: "out", frown: 0.6 },
  offer: { ...CALM, lean: 0.03, nod: 0.04, left: "give", right: "give", worry: 0.5 },
  kneel: { ...CALM, lean: 0.1, kneel: 1, nod: 0.26, left: "palms", right: "palms", sad: 0.6, worry: 0.8, shut: 0.35 },
};
const NUMBERS = Object.keys(CALM) as (keyof typeof CALM)[];
const copyOf = (r: Reach): Reach => ({ at: r.at.clone(), elbow: r.elbow.clone(), fingers: r.fingers.clone(), palm: r.palm.clone() });

/** How the mouth is held while speaking, from 0 to 1. */
export type Mouth = { open: number; round: number; wide: number };

const textures = new Map<Cloth, { map: Texture; sheen: Texture }>();
/** People dressed alike share one cloth. */
function dyed(cloth: Cloth) {
  if (!textures.has(cloth)) textures.set(cloth, { map: clothTexture(cloth), sheen: sheenTexture(cloth) });
  return textures.get(cloth)!;
}

/** One of the people in the tales. */
export class Doll {
  readonly root = new Group();
  private person: Person;
  readonly body: Group;
  readonly head: Group;
  readonly neck: Object3D;
  readonly size: number;
  private own: MeshStandardMaterial[] = []; // what lights up when this one is pointed at
  private held: Partial<Record<Held, Object3D>> = {};
  private armed: "club" | "sword" | null = null;
  private eyes: Object3D[] = [];
  private spare: ReturnType<Person["spare"]> | null = null;
  private now = { ...CALM };
  private hands!: Record<HandName, Reach>;
  private have = { L: copyOf(HANDS.down), R: copyOf(HANDS.down) };
  private step = 0;
  private walk = 0;
  private mouth: Mouth = { open: 0, round: 0, wide: 0 };
  /** Set from the sound while this one speaks. */
  readonly speech: Mouth = { open: 0, round: 0, wide: 0 };
  /** 0 is under the ground, 1 is standing on it. */
  presence = 0;
  target: { x: number; z: number; face: number; pose: Pose; here: boolean; holds?: Held } = { x: 0, z: 0, face: 0, pose: "stand", here: false };
  private seed = Math.random() * 10;

  constructor(readonly name: Name, private surfaces: Surfaces, private people: People) {
    const look = LOOKS[name], { shape } = look;
    this.size = look.size ?? 1;
    this.person = new Person(people, shape);
    this.body = this.person.body;
    this.head = this.person.head;
    this.neck = this.person.neck;
    this.hands = Object.fromEntries(Object.entries(HANDS).map(([key, reach]) => [key, this.person.fit(reach)])) as Record<HandName, Reach>;
    this.dress(look);
    this.adorn(look);
    this.makeHead(look);
    this.equip(look);
    this.head.scale.setScalar(this.size);
    this.body.scale.setScalar(this.size);
    this.root.add(this.body);
    this.root.visible = this.head.visible = false;
  }

  private mine<M extends MeshStandardMaterial>(material: M): M {
    this.own.push(material);
    return material;
  }

  /** The skin that shows, and the cloth over the rest. */
  private dress(look: Look) {
    const { person, people, surfaces: s } = this, { shape, cloth } = look, { joints } = people.person(shape), woman = FEMALE.includes(shape);
    const waist = joints.thighL[1] + (woman ? 0.115 : 0.1) * (shape === "child" ? 0.7 : 1), low = woman ? 0.03 : joints.shinL[1] * (shape === "child" ? 0.72 : 0.5);
    const cut = look.top === "bare" ? null : { ...TOPS[look.top], bottom: look.top === "shirt" ? waist - 0.04 : waist + (joints.neck[1] - waist) * 0.43 };
    if (cut && shape === "child") Object.assign(cut, { neck: 0.075 });
    const covered = cut && inside(people, shape, cut), at = people.at(shape);

    const skin = this.mine(new MeshStandardMaterial({ color: skinColour(look.skin), map: people.skins.body, roughness: 0.5, normalMap: bumps(s.skin, 9), normalScale: new Vector2(0.16, 0.16) }));
    const bare = once(`skin ${shape} ${look.top}`, () => people.cut(shape, [
      ...people.keep(people.index("torso"), i => at[i * 3 + 1] > waist - 0.05 && (!covered || covered(i) < 0.03)),
      ...people.keep(people.index("arms"), i => !covered || covered(i) < 0.03),
      ...people.keep(people.index("legs"), i => at[i * 3 + 1] < low + 0.14),
    ], { moves: ["gripL", "gripR"] }));
    person.wear(bare, skin);
    if (look.many) {
      this.spare = person.spare(["collarL", "upperL", "lowerL", "handL", "collarR", "upperR", "lowerR", "handR"]);
      person.wear(once(`arms ${shape}`, () => people.cut(shape, people.index("arms"), { moves: ["gripL", "gripR"] })), skin, this.spare.skeleton);
    }

    const { map, sheen } = dyed(cloth);
    const dye = this.mine(new MeshStandardMaterial({ map, roughnessMap: sheen, metalnessMap: sheen, roughness: 1, metalness: 1, normalMap: bumps(s.weave, 30), normalScale: new Vector2(0.25, 0.25), side: 2 }));
    person.wear(skirt(people, shape, { kind: woman ? "sari" : "dhoti", top: waist, hem: low }), dye);
    person.attach("hips", mesh(belt(people, shape, waist - 0.015, woman || cloth.necklace ? 0.0065 : 0.009), woman || cloth.necklace ? GOLD : fabric(s, cloth.trim)));
    if (cut) person.wear(top(people, shape, cut), this.mine(woven(s, cloth.top, cloth.trim, { band: woman ? 0.014 : 0.02 })));

    const over = woman ? { wide: 0.17, off: 0.012, folds: 0.004, slope: 0.95 } : { wide: 0.1, off: cut ? 0.02 : 0.009, folds: 0.004, slope: 0.98 };
    const drape = woman ? cloth.drape : look.sash;
    if (drape) person.wear(sash(people, shape, over), this.mine(woven(s, drape, cloth.trim, { band: 0.02, across: 8, metal: woman ? 0.7 : 0.25, over: 0.025 })));
    if (cloth.thread) person.wear(sash(people, shape, { wide: 0.012, off: 0.004, slope: 0.86, from: -1.9, to: 4.4 }), new MeshStandardMaterial({ color: "#d8cdb0", roughness: 0.8, side: 2 }));

    // Where a head has been.
    const stump = () => mesh(new SphereGeometry(shape === "child" || woman ? 0.041 : 0.049, 24, 12).scale(1, 0.25, 1.05), new MeshStandardMaterial({ color: "#3a0605", roughness: 0.35 }));
    const under = stump(), above = stump();
    above.position.copy(person.joint("neck")).add(v(0, 0.006, -0.004));
    person.attach("neck", above);
    under.position.copy(person.joint("neck")).add(v(0, -0.012, 0));
    person.crown(under);
  }

  /** Beads, bangles and anklets. */
  private adorn(look: Look) {
    const { person, people } = this, { shape, cloth } = look, woman = FEMALE.includes(shape), { joints } = people.person(shape);
    if (cloth.necklace) {
      const from = woman ? 0.02 : 0.016, beads = once(`beads ${shape}`, () => {
        const all: BufferGeometry[] = [], base = joints.neck[1] - 0.045;
        for (const [low, count, size] of [[0.075, 31, 0.0042], [0.135, 43, 0.005], ...(woman ? [[0.215, 57, 0.0042]] : [])] as const) for (let i = 0; i < count; i++) {
          const t = (i / (count - 1)) * 2 - 1, x = t * (0.066 + low * 0.06), y = base - low * (1 - Math.abs(t) ** 2.2), hit = people.touch(shape, ["torso"], v(x, y, 0), v(0, 0, 1));
          if (hit) all.push(new SphereGeometry(i === (count - 1) / 2 ? size * 2.2 : size, 7, 5).translate(hit.at.x, hit.at.y, hit.at.z + from));
        }
        return joined(all);
      });
      person.attach("chest", mesh(beads, GOLD));
    }
    for (const side of ["L", "R"] as const) {
      const wrist = person.joint(`hand${side}`), elbow = person.joint(`lower${side}`), way = wrist.clone().sub(elbow).normalize();
      const ring = (r: number, thick: number, along: number) => {
        const m = new Object3D();
        m.position.copy(wrist).addScaledVector(way, -along);
        m.lookAt(wrist.clone().addScaledVector(way, 1));
        m.updateMatrix();
        return new TorusGeometry(r, thick, 6, 28).scale(1.1, 0.92, 1).applyMatrix4(m.matrix);
      };
      const wide = woman ? 0.027 : shape === "child" ? 0.024 : 0.033;
      person.attach(`lower${side}`, mesh(once(`bangles ${shape} ${side}`, () => joined(Array.from({ length: woman ? 6 : 1 }, (_, i) => ring(wide + (i % 2) * 0.001, woman ? 0.0021 : 0.0042, 0.022 + i * 0.0062)))), GOLD));
      if (woman) {
        const ankle = person.joint(`foot${side}`);
        person.attach(`shin${side}`, mesh(once(`anklet ${shape} ${side}`, () => new TorusGeometry(0.04, 0.003, 6, 30).rotateX(Math.PI / 2 + 0.2).translate(ankle.x, ankle.y + 0.03, ankle.z - 0.012)), GOLD));
      }
    }
  }

  private makeHead(look: Look) {
    const { person, people, surfaces: s } = this, { shape } = look, woman = FEMALE.includes(shape), { eye, ball, marks } = people.person(shape), face = onFace(people, shape), round = roundHead(people, shape);
    const whole = people.index("head"), at = people.at(shape);
    const skin = this.mine(new MeshStandardMaterial({ color: skinColour(look.skin), map: people.skins[shape === "crone" || !AGED.includes(shape) ? (woman ? "woman" : "man") : "old"], roughness: 0.5, normalMap: bumps(s.skin, 7), normalScale: new Vector2(0.22, 0.22) }));
    person.crown(new Mesh(once(`head ${shape}`, () => people.cut(shape, whole, { moves: MOVES, face: true })), skin), true, true);
    person.crown(new Mesh(once(`teeth ${shape}`, () => people.cut(shape, people.index("teeth"), { moves: MOVES, face: true, push: (_, p) => p.add(v(0, 0, -0.0028)) })), new MeshPhysicalMaterial({ color: "#cfc2a6", roughness: 0.3, clearcoat: 0.6 })), true);
    person.crown(new Mesh(once(`tongue ${shape}`, () => people.cut(shape, people.index("tongue"), { moves: MOVES, face: true })), new MeshStandardMaterial({ color: "#6e2620", roughness: 0.45 })), true);
    person.crown(new Mesh(once(`lashes ${shape}`, () => people.cut(shape, people.index("lashes"), { moves: MOVES, face: true })), new MeshStandardMaterial({ color: "#0a0605", roughness: 0.8, side: 2, transparent: true, opacity: woman ? 0.85 : 0.4 })), true);

    const white = new MeshPhysicalMaterial({ map: eyeTexture(look.iris ?? "#6a3a1a"), roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 });
    for (const side of [1, -1]) {
      const pupil = new Mesh(new SphereGeometry(ball * 0.985, 28, 20), white);
      pupil.receiveShadow = true;
      const socket = group(pupil);
      socket.position.set(eye[0] * side, eye[1], eye[2]);
      person.crown(socket);
      this.eyes.push(pupil);
    }

    // Hair grows out of the skin, so its edge is as uneven as real hair.
    if (look.hair) {
      const grown = people.hair(woman), strands = this.mine(new MeshStandardMaterial({ color: look.hair, map: s.hair.map, normalMap: s.hair.normalMap, normalScale: new Vector2(0.4, 0.4), roughness: 0.62, side: 2 }));
      const full = woman || look.style === "topknot" ? 0.01 : 0.012, edge = hem(strands.clone(), "", "", `
        float strand = floor(vMapUv.x * 520.), root = fract(sin(strand * 12.99 + floor(vMapUv.y * 9. + fract(strand * .37)) * 78.23) * 43758.5);
        if (vEdge < .06 + root * .8) discard;`);
      this.mine(edge);
      const cap = once(`hair ${shape} ${full}`, () => {
        const g = people.cut(shape, people.keep(whole, i => grown[i] > 0), {
          face: true, extra: { edge: i => grown[i] / 255 },
          push: (i, p, n) => {
            const t = grown[i] / 255, parting = woman ? Math.exp(-((p.x / 0.004) ** 2)) * (p.z > 0.0 ? 1 : 0) * 0.005 : 0;
            return p.addScaledVector(n, 0.0006 + t * (full - 0.0006) - parting);
          },
        });
        // Strands run back from the forehead.
        const uv = g.attributes.uv, pos = g.attributes.position;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.atan2(pos.getX(i), pos.getY(i) - eye[1] + 0.02) * 1.3, pos.getZ(i) * 5 - pos.getY(i) * 1.5);
        g.computeVertexNormals();
        return g;
      });
      person.crown(new Mesh(cap, edge), false, true);
      const middle = eye[1] + 0.02, back = marks.back[2];
      if (look.style === "bun") {
        const flowers = new MeshStandardMaterial({ color: "#efe8d2", roughness: 0.7 }), y = middle - 0.005, z = back - 0.028;
        person.crown(mesh(joined([new TorusGeometry(0.025, 0.022, 14, 28), new SphereGeometry(0.026, 16, 12)]).rotateX(0.2).translate(0, y, z), strands));
        person.crown(mesh(joined(Array.from({ length: 20 }, (_, i) => new SphereGeometry(0.0078, 8, 6).translate(Math.sin(i * 0.314) * 0.049, y + Math.cos(i * 0.314) * 0.049, z + 0.006 + (i % 2) * 0.005))), flowers));
      }
      if (look.style === "topknot") {
        const y = marks.top[1], z = marks.top[2] - 0.03;
        person.crown(mesh(joined([new SphereGeometry(0.031, 22, 16).scale(1, 0.95, 1).translate(0, y + 0.03, z), new SphereGeometry(0.02, 16, 10).scale(1.1, 0.6, 1.1).translate(0, y + 0.004, z)]), strands));
        person.crown(mesh(new TorusGeometry(0.019, 0.0055, 8, 22).rotateX(Math.PI / 2).translate(0, y + 0.012, z), fabric(s, "#a01c10")));
      }
      if (look.style === "plait") {
        const down = (t: number) => v(Math.sin(t * 5) * 0.008, middle - 0.03 - t * 0.46, back - 0.018 - Math.sin(Math.min(1, t * 1.7) * 2.6) * 0.045);
        person.crown(mesh(joined([0, 1, 2].map(k => limb(Array.from({ length: 34 }, (_, i) => {
          const t = i / 33, a = t * 27 + (k * Math.PI * 2) / 3;
          return down(t).add(v(Math.sin(a) * 0.013, 0, Math.cos(a) * 0.008).multiplyScalar(1 - t * 0.55));
        }), t => 0.0125 * (1 - t * 0.6), { sides: 7, rings: 70, tile: 0.06 }))), strands));
        person.crown(mesh(joined(Array.from({ length: 11 }, (_, i) => new SphereGeometry(0.0095, 8, 6).translate(Math.sin(i * 0.6 - 3) * 0.05, middle + 0.006 + Math.cos(i * 0.6 - 3) * 0.018, back - 0.012))), new MeshStandardMaterial({ color: "#d9861a", roughness: 0.8 })));
      }
    }

    // The crown and turban sit on the hairline.
    const wear = (thing: Group, x: number, y: number, z: number, up: number) => {
      thing.scale.set(x, y, z);
      thing.position.set(0, eye[1] + up, 0.024);
      thing.rotation.x = -0.12;
      person.crown(thing, false, true);
    };
    if (look.crown) wear(crown(), 0.4, 0.42, 0.49, 0.002);
    if (look.turban) wear(turban(look.turban, s), 0.4, 0.44, 0.48, 0.002);

    if (look.tilak) {
      const red = new MeshStandardMaterial({ color: "#9c140c", roughness: 0.75 }), ash = new MeshStandardMaterial({ color: "#cfc5b2", roughness: 1, transparent: true, opacity: 0.75 });
      if (look.tilak === "dot") {
        const dot = mesh(new SphereGeometry(0.0052, 14, 10).scale(1, 1, 0.22), red);
        dot.position.copy(face(0, 0.03, 0.0004));
        dot.rotation.x = -0.2;
        person.crown(dot);
      }
      const flat = (path: Vector3[], wide: number) => limb(path, () => wide, { sides: 6, rings: 20 });
      if (look.tilak === "line") person.crown(mesh(flat(Array.from({ length: 6 }, (_, i) => face(0, 0.02 + i * 0.0075, -0.0012)), 0.0026), red));
      if (look.tilak === "ash") person.crown(mesh(joined([0, 1, 2].map(k => flat(Array.from({ length: 9 }, (_, i) => face((i / 8 - 0.5) * 0.062, 0.031 + k * 0.0085 + 0.002 * Math.cos((i / 8 - 0.5) * 3), -0.0014)), 0.0024))), ash));
    }
    if (look.ring) {
      const p = face(0.0165, marks.nostril[1] - eye[1] - 0.006, 0.001), ring = mesh(new TorusGeometry(0.0062, 0.0008, 8, 22), GOLD);
      ring.position.copy(p).add(v(0.001, -0.003, 0));
      ring.rotation.y = 0.9;
      person.crown(ring);
    }
    if (woman) {
      const [x, y, z] = marks.lobe;
      person.crown(mesh(joined([1, -1].flatMap(side => [new SphereGeometry(0.0058, 12, 8).translate(side * (x + 0.003), y - 0.004, z), new ConeGeometry(0.0095, 0.018, 16, 1, true).translate(side * (x + 0.003), y - 0.02, z), new SphereGeometry(0.0034, 8, 6).translate(side * (x + 0.003), y - 0.032, z)])), GOLD));
    }
    if (look.mask) {
      const cheek = eye[1] - 0.016, g = once(`mask ${shape}`, () => people.cut(shape, people.keep(whole, i => at[i * 3 + 1] < cheek + 0.03 && at[i * 3 + 1] > marks.chin[1] - 0.09 && Math.abs(at[i * 3]) < 0.0735), {
        face: true, moves: ["open", "part", "round", "wide"],
        push: (i, p, n) => p.addScaledVector(n, 0.0065 + 0.002 * Math.sin(p.y * 130 + Math.abs(p.x) * 90)).add(v(0, 0, p.z > 0.09 ? 0.003 : 0)),
        extra: { edge: (i, p) => cheek + Math.min(0.02, Math.abs(p.x) * 0.22) - p.y },
      }));
      person.crown(new Mesh(g, woven(s, look.mask, "#3c1512", { across: 14, band: 0.006, metal: 0 })), true);
      return;
    }
    this.addBeard(look, face, round);
  }

  private addBeard(look: Look, face: ReturnType<typeof onFace>, round: ReturnType<typeof roundHead>) {
    if (!look.moustache && !look.beard) return;
    const { marks, eye } = this.people.person(look.shape), lip = marks.mouth[1] - eye[1], roll = dice(5), colour = new MeshStandardMaterial({ color: look.beard ?? look.hair, roughness: 0.62 });
    const strand = (path: Vector3[], thick: number) => limb(path, t => thick * (1 - t * 0.8), { sides: 3, rings: 4, tile: 0.1 });
    const hairs: BufferGeometry[] = [];
    if (look.moustache) {
      const thick = look.moustache === "thick";
      for (let i = 0; i < (thick ? 170 : 90); i++) {
        const side = i % 2 ? 1 : -1, t = roll() ** 0.85, x = 0.002 + t * 0.026, y = lip + 0.0105 + 0.003 * (1 - t) + (roll() - 0.35) * (thick ? 0.0075 : 0.0035) * (1 - t * 0.5), long = (thick ? 0.0105 : 0.007) * (0.8 + t * 0.9);
        const root = face(side * x, y, 0), near = face(side * (x + long * 0.55), y - 0.002 - (1 - t) * 0.002, thick ? 0.004 : 0.0015), end = face(side * (x + long), y - 0.0045 * (1 - t) + (thick ? t * t * 0.008 : 0), thick ? 0.0045 + t * 0.002 : 0.0015);
        hairs.push(strand([root, near, end], thick ? 0.0009 : 0.00065));
      }
    }
    if (look.beard) {
      const long = look.shape === "gaunt" ? 0.2 : 0.13;
      for (let i = 0; i < 700; i++) {
        const a = (roll() - 0.5) * 2.9, up = roll(), y = lip - 0.012 - up * 0.036 + Math.abs(a) ** 1.6 * 0.026, root = round(a, y, -0.001), fall = (0.012 + long * Math.cos(Math.min(1.45, Math.abs(a))) ** 2.4) * (0.65 + roll() * 0.5), out = v(root.x, 0, root.z - 0.03).normalize();
        const sway = (roll() - 0.5) * 0.02;
        hairs.push(strand([root, root.clone().addScaledVector(out, 0.007).add(v(0, -fall * 0.3, 0)), root.clone().multiply(v(0.72, 1, 1)).addScaledVector(out, 0.009).add(v(sway * 0.5, -fall * 0.7, 0)), root.clone().multiply(v(0.4, 1, 0.98)).add(v(sway, -fall, 0))], 0.00095));
      }
    }
    this.person.crown(mesh(once(`beard ${look.shape} ${look.moustache} ${Boolean(look.beard)}`, () => joined(hairs)), colour));
  }

  private equip(look: Look) {
    const { person, surfaces: s } = this;
    if (this.name.startsWith("bandit")) {
      const wood = new MeshStandardMaterial({ map: s.bark.map, normalMap: s.bark.normalMap, color: "#d8c0a8", roughness: 0.9 });
      person.palm("R").add(mesh(limb(points([[0, 0, -0.14], [0.006, 0.006, 0.16], [0, 0, 0.5]]), t => 0.017 + 0.036 * t * t, { sides: 14, rings: 16, gnarl: 0.12, tile: 0.3 }), wood));
      this.armed = "club";
    }
    if (this.name === "king") {
      const steel = new MeshStandardMaterial({ color: "#b9c2ca", roughness: 0.24, metalness: 1 });
      // A curved talwar.
      const blade = mesh(limb(points([[0, 0, 0.05], [0, -0.015, 0.32], [0, 0.03, 0.58], [0, 0.11, 0.78]]), t => 0.024 * (1 - t ** 5), { sides: 4, rings: 26 }).scale(0.18, 1, 1), steel);
      const hilt = mesh(joined([new CylinderGeometry(0.0115, 0.0115, 0.12, 12).rotateX(Math.PI / 2), new SphereGeometry(0.029, 16, 10).scale(1, 1, 0.3).translate(0, 0, -0.065), new SphereGeometry(0.045, 16, 8).scale(0.45, 1, 0.18).translate(0, 0, 0.052)]), GOLD);
      person.palm("R").add(blade, hilt);
      this.armed = "sword";
    }
    if (this.name === "goddess") {
      const rays = Array.from({ length: 32 }, (_, i) => {
        const a = (i / 32) * Math.PI * 2, long = i % 2 ? 0.045 : 0.085;
        return new ConeGeometry(0.0085, long, 8).scale(1, 1, 0.4).rotateZ(-a).translate(Math.sin(a) * (0.19 + long / 2), Math.cos(a) * (0.19 + long / 2), 0);
      });
      const halo = mesh(joined([new TorusGeometry(0.186, 0.007, 10, 64), new TorusGeometry(0.17, 0.003, 8, 64), ...rays]), GOLD);
      halo.position.set(0, this.people.person(look.shape).eye[1] + 0.03, -0.085);
      person.crown(halo);
    }
    if (look === SUITOR) {
      const clay = new MeshStandardMaterial({ color: "#8f4322", roughness: 0.9, normalMap: s.stone.normalMap }), red = fabric(s, "#8f1c12", { normalScale: new Vector2(0.08, 0.08) }), paper = new MeshStandardMaterial({ color: "#c4a56c", roughness: 0.85, normalMap: s.skin.normalMap });
      const things: Record<Held, Object3D> = {
        pot: group(mesh(turned([[0.001, 0], [0.065, 0.01], [0.105, 0.08], [0.055, 0.165], [0.072, 0.195]]), clay)),
        bones: group(mesh(sculpt(0.095, [1, 0.85, 1], [], 0, 0.04), red, 0, 0.08), mesh(new ConeGeometry(0.045, 0.1, 16), red, 0, 0.185)),
        book: group(...Array.from({ length: 7 }, (_, i) => mesh(new CylinderGeometry(0.02, 0.02, 0.32, 4).rotateZ(Math.PI / 2).scale(1, 0.25, 2.4), paper, (i % 3) * 0.004, 0.02 + i * 0.011))),
      };
      for (const [key, thing] of Object.entries(things) as [Held, Object3D][]) {
        const shoulder = person.joint("upperL");
        thing.position.set(0, shoulder.y - 0.19, shoulder.z + 0.31);
        thing.visible = false;
        person.attach("chest", thing);
        this.held[key] = thing;
      }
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

  /** Which way each hand goes in this pose, given what it carries. */
  private wanted(side: Side): HandName {
    const { pose, holds } = this.target;
    if (holds && !(pose === "raise" && side === "R")) return "under";
    if (this.armed && side === "R") return pose === "raise" ? "over" : pose === "strike" ? "chop" : pose === "fallen" ? "laid" : "guard";
    return POSES[pose][side === "L" ? "left" : "right"];
  }

  private swing = copyOf(HANDS.down);

  update(dt: number, time: number, treading: boolean) {
    const { target, root, person, now } = this;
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

    const pose = POSES[target.pose];
    for (const key of NUMBERS) now[key] = damp(now[key], pose[key], key === "shut" ? 9 : 5, dt);
    this.walk = damp(this.walk, walking ? 1 : 0, 8, dt);
    this.step += dt * (treading ? 6.4 : 8.5) * (walking ? 1 : 0);
    const { walk, step } = this, breath = Math.sin(time * 1.7 + this.seed), sob = target.pose === "weep" ? Math.sin(time * 9) * 0.5 + Math.sin(time * 5.3) * 0.5 : 0;

    // Legs: walking, bending or kneeling. The hips drop by just enough to keep the feet on the ground.
    let sink = 0;
    for (const side of ["L", "R"] as const) {
      const way = side === "L" ? 1 : -1, forward = Math.sin(step) * way, lift = Math.max(0, Math.cos(step) * way), bend = now.sink * (1 - now.kneel);
      const thigh = -forward * 0.42 * walk - lift * 0.2 * walk - bend * 1.05 - now.kneel * 0.12, shin = (lift * 0.75 + 0.1) * walk + bend * 1.95 + now.kneel * 1.68;
      person.leg(side, thigh, shin, forward * 0.16 * walk - bend * 0.9 + now.kneel * 0.75, now.kneel * 0.08);
      sink = side === "L" ? person.sink(thigh, shin) : Math.min(sink, person.sink(thigh, shin));
    }
    this.body.rotation.set(-now.flat * 1.52, 0, Math.sin(step) * 0.018 * walk);
    this.body.position.set(0, now.flat * 0.13 * this.size, now.flat * 0.8 * this.size);
    root.position.y = (this.presence - 1) * 2.4 * this.size - sink * this.size * (1 - now.flat);

    const { bones } = person, bend = now.lean + breath * 0.006 + sob * 0.012;
    bones.hips.rotation.y = Math.sin(step) * 0.07 * walk;
    bones.spine.rotation.set(bend * 0.6, -Math.sin(step) * 0.05 * walk, breath * 0.004);
    bones.chest.rotation.set(bend * 0.4 + breath * 0.008, -Math.sin(step) * 0.06 * walk, 0);
    bones.neck.rotation.set(now.nod - now.flat * 0.05 + breath * 0.01 + sob * 0.02, 0, Math.sin(time * 0.5 + this.seed) * 0.025);

    for (const side of ["L", "R"] as const) {
      const name = this.wanted(side), want = this.hands[name], have = this.have[side], s = this.swing, t = 1 - Math.exp(-6 * dt);
      for (const key of ["at", "elbow", "fingers", "palm"] as const) s[key].copy(have[key].lerp(want[key], t));
      s.at.z += Math.sin(step) * (side === "L" ? -0.26 : 0.26) * walk * (name === "down" ? 1 : 0.2);
      s.at.y += breath * 0.006 + sob * 0.01;
      person.reach(side, s);
      person.grip(side, side === "R" && this.armed ? 1 : name === "down" ? 0.28 : 0.08);
      if (this.spare) {
        const lift = target.pose === "raise" ? 0.25 : 0;
        s.at.set(0.78, 0.36 + lift + breath * 0.02, 0.22);
        s.elbow.set(0.4, -1, -0.2);
        s.fingers.set(0.15, 1, 0.12);
        s.palm.set(-0.1, 0, 1);
        this.spare.bones[`collar${side}`].rotation.set(0, (side === "L" ? 1 : -1) * 0.35, (side === "L" ? 1 : -1) * -0.12);
        person.reach(side, s, this.spare.bones);
      }
    }
    for (const [key, thing] of Object.entries(this.held)) thing.visible = key === target.holds;

    this.feel(dt, time, sob);
  }

  private feel(dt: number, time: number, sob: number) {
    const { now, person, speech, mouth } = this, blink = Math.sin(time * 0.9 + this.seed * 3) > 0.985;
    for (const key of ["open", "round", "wide"] as const) mouth[key] = damp(mouth[key], speech[key], 26, dt);
    this.shut = damp(this.shut, blink ? 1 : 0, 24, dt);
    person.face("blink", Math.max(this.shut, now.shut));
    person.face("open", Math.min(1, now.mouth * (0.35 + sob * 0.2) + mouth.open * 0.75));
    person.face("part", Math.min(1, now.mouth * 0.5 + mouth.open * 0.5));
    person.face("round", mouth.round * 0.8);
    person.face("wide", mouth.wide * 0.6);
    person.face("sad", now.sad * 0.8);
    person.face("frown", now.frown);
    person.face("worry", now.worry);
    // Small darting looks, as living eyes make.
    const glance = Math.sin(Math.floor(time * 0.7 + this.seed) * 12.9) * 0.16;
    for (const eye of this.eyes) eye.rotation.y = damp(eye.rotation.y, glance, 16, dt);
  }
  private shut = 0;

  /** Lights up the one the player is pointing at, or the one speaking. */
  glow(amount: number) {
    for (const material of this.own) material.emissive.setRGB(0.2 * amount, 0.075 * amount, 0.012 * amount);
  }
}
