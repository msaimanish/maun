import {
  BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Quaternion, SphereGeometry, type Material, type SkinnedMesh, TorusGeometry, Vector2, Vector3, type BufferGeometry, type Texture,
} from "three";
import type { Doll as Name, Held, Pose } from "../../lib/staging";
import { belt, beneath, folding, hem, inside, KNEEL, once, sash, skirt, top, woven, type Top } from "./cloth";
import { crown, turban } from "./hats";
import { LOOKS, SUITOR, type Look } from "./looks";
import { clothTexture, eyeTexture, sheenTexture, type Cloth } from "./paint";
import { between, drift, FALL, hump, limit, Pull, smooth, Sometimes, Spring } from "./motion";
import { skinColour, type Move, type People, type Shape } from "./people";
import { damp, Person, turn, type Reach, type Side } from "./person";
import { dice, limb, mesh, points, sculpt, v, type Path } from "./shape";
import { GOLD, group, joined, lacquer, locks, tube, turned } from "./stuff";
import { Walker, type Gait, type Goal } from "./steps";
import { bumps, fabric, type Surfaces } from "./surfaces";
import { cover, veil } from "./veil";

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

/** How steeply a cloth crosses the chest, in radians. */
const SLOPE = 1.12;

type HandName = keyof typeof HANDS;
type Angles = {
  lean: number; sink: number; kneel: number; nod: number; flat: number; /** How far the right shoulder is forward. */ twist: number; left: HandName; right: HandName;
  /** What the face does. */ sad: number; frown: number; worry: number; shut: number; mouth: number;
};
const hand = (at: Path[number], elbow: Path[number], fingers: Path[number], palm: Path[number], middle?: number): Reach => ({ at: v(...at), elbow: v(...elbow), fingers: v(...fingers), palm: v(...palm), middle });
const HANDS = {
  down: hand([0.14, -0.95, 0.12], [0.35, 0, -1], [-0.06, -1, 0.16], [-1, 0, 0.15]),
  palms: hand([0, -0.32, 0.5], [1, -0.75, 0], [0, 1, 0.3], [-1, 0, 0]),
  face: hand([0, 0.2, 0.5], [0.55, -1, 0.1], [0, 1, 0], [0, 0, -1]),
  high: hand([0.42, 0.82, 0.3], [1, 0, -0.35], [0.12, 1, 0.1], [-0.1, -0.1, 1]),
  give: hand([0, -0.4, 0.74], [0.3, -1, -0.2], [-0.12, 0.12, 1], [-0.25, 1, 0.1], 0.15),
  out: hand([-0.05, 0.02, 0.98], [0.3, -1, 0], [-0.1, 0.02, 1], [-0.3, -1, 0]),
  laid: hand([0.4, -0.9, 0.02], [1, 0, -0.4], [0.2, -1, 0.05], [-0.3, 0, 1]),
  guard: hand([0.3, -0.74, 0.42], [0.5, -0.2, -1], [-0.1, -0.45, 1], [-1, -0.15, -0.1]),
  over: hand([0.3, 0.62, 0.42], [1, 0.1, -0.2], [0.05, 0.75, -0.6], [-0.9, 0, 0.3]),
  chop: hand([-0.2, 0, 0.95], [0.8, -0.6, 0], [-0.1, 0.1, 1], [-1, 0, 0]),
  // A club comes out of the fist beside the thumb: back over the shoulder, then down on a head.
  lift: hand([0.34, 0.6, 0.3], [1, 0.1, -0.2], [0.05, 0.75, 0.6], [-1, 0, 0]),
  blow: hand([-0.1, 0.4, 0.5], [0.9, -0.6, 0], [-0.1, -0.5, 0.85], [-1, 0, 0]),
  // For someone who only stands there: a hand on the hip, both hands together in front, or both behind the back.
  waist: hand([0.24, -0.6, 0.12], [1, -0.1, -0.5], [-0.75, -0.55, 0.35], [-0.6, 0.1, -0.8]),
  clasp: hand([-0.1, -0.7, 0.4], [1, -0.4, -0.5], [-0.75, -0.6, 0.3], [-0.2, 0.1, -1]),
  behind: hand([0.02, -0.78, -0.3], [1, -0.1, -0.35], [-0.85, -0.5, -0.1], [0.1, 0, -1]),
  // Round a pole that stands beside him.
  staff: hand([0.3, -0.42, 0.5], [0.8, -0.7, -0.5], [-0.25, 0.1, 1], [-1, 0, 0]),
  hook: hand([0.36, -0.88, 0.17], [1, 0, -0.8], [-1, -0.12, 0.12], [-0.1, 0, -1]),
  hip: hand([0.3, -0.72, 0.42], [1, -0.2, -0.8], [-0.1, -0.35, 1], [-1, -0.15, -0.1]),
  under: hand([0, -0.5, 0.52], [0.6, -1, -0.3], [-0.8, 0.05, 0.8], [-0.1, 1, 0.1], 0.1),
  // For someone talking: an open hand, or a hand on the heart.
  tell: hand([0.2, -0.46, 0.56], [0.7, -1, -0.5], [-0.05, 0.25, 1], [-0.5, 0.9, 0.15]),
  heart: hand([-0.2, -0.42, 0.42], [1, -0.7, 0.1], [-0.95, 0.35, 0.1], [0, 0, -1]),
};
/** How straight and close together the fingers are. Hands that hold something keep their own shape. */
const FLAT: Partial<Record<HandName, number>> = { palms: 1, face: 1, down: 0.45, give: 0.6, out: 0.6, high: 0.45, laid: 0.45, tell: 0.5, heart: 0.7, waist: 0.6, clasp: 0.8, behind: 0.6 };
/** The ways to stand, and nothing means arms down. The first ones are the commonest. */
const RESTS: (HandName | null)[] = ["clasp", "waist", "behind", "clasp", null];
const CALM = { lean: 0, sink: 0, kneel: 0, nod: 0, flat: 0, twist: 0, sad: 0, frown: 0, worry: 0, shut: 0, mouth: 0 };
const POSES: Record<Pose, Angles> = {
  stand: { ...CALM, left: "down", right: "down" },
  weep: { ...CALM, lean: 0.16, sink: 0.32, nod: 0.3, left: "face", right: "face", sad: 1, worry: 1, shut: 0.8, mouth: 0.25 },
  pray: { ...CALM, lean: 0.06, nod: 0.14, left: "palms", right: "palms", shut: 0.35, worry: 0.3 },
  raise: { ...CALM, lean: -0.05, nod: -0.12, left: "high", right: "high", worry: 0.6, mouth: 0.4 },
  bow: { ...CALM, lean: 0.5, nod: 0.22, left: "palms", right: "palms", shut: 0.45 },
  fallen: { ...CALM, flat: 1, left: "laid", right: "laid", shut: 1 },
  strike: { ...CALM, lean: 0.22, sink: 0.3, twist: 0.3, left: "guard", right: "chop", frown: 1, mouth: 0.45 },
  point: { ...CALM, lean: 0.04, twist: 0.12, left: "down", right: "out", frown: 0.6 },
  offer: { ...CALM, lean: 0.03, nod: 0.04, left: "give", right: "give", worry: 0.5 },
  kneel: { ...CALM, lean: 0.1, kneel: 1, nod: 0.26, left: "palms", right: "palms", sad: 0.6, worry: 0.8, shut: 0.35 },
};
/** How a pose is taken up. The parts of the body start one after another, in seconds, so that it never moves all at once. */
type Rhythm = { quick: number; firm: number; hips: number; chest: number; head: number; hands: number; /** How far it goes the other way first. */ wind: number };
const RHYTHM: Record<Pose, Rhythm> = {
  stand: { quick: 5, firm: 0.9, hips: 0, chest: 0.06, head: 0.14, hands: 0.1, wind: 0 },
  // The hands fly to the face, and then the knees and back give way.
  weep: { quick: 6, firm: 0.9, hips: 0.34, chest: 0.2, head: 0.1, hands: 0, wind: 0.12 },
  pray: { quick: 4.6, firm: 1, hips: 0, chest: 0.2, head: 0.4, hands: 0.04, wind: 0 },
  raise: { quick: 8.5, firm: 0.62, hips: 0, chest: 0.05, head: 0.1, hands: 0.1, wind: 0.14 },
  bow: { quick: 3.8, firm: 0.95, hips: 0.22, chest: 0.3, head: 0.46, hands: 0, wind: 0.1 },
  fallen: { quick: 6, firm: 0.6, hips: 0, chest: 0, head: 0.12, hands: 0.1, wind: 0 },
  strike: { quick: 15, firm: 0.6, hips: 0.04, chest: 0.08, head: 0.04, hands: 0.13, wind: 0.22 },
  point: { quick: 8, firm: 0.68, hips: 0, chest: 0.05, head: 0, hands: 0.12, wind: 0.1 },
  offer: { quick: 4.8, firm: 0.85, hips: 0, chest: 0.08, head: 0.2, hands: 0.1, wind: 0.05 },
  kneel: { quick: 4.4, firm: 1, hips: 0.16, chest: 0.1, head: 0.75, hands: 0.55, wind: 0.05 },
};
/** Seconds to burn into view, and out of it. */
const COMES = 0.6, GOES = 0.65;
const SIDES = ["L", "R"] as const, ACROSS = v(1, 0, 0), UP = v(0, 1, 0), AHEAD = v(0, 0, 1), STILL = new Quaternion();
/** How far back a body lies, in radians. */
const LIES = -1.52;
const SHARED = new Set<Material>([GOLD]);
/** Those who kneel or fall in the tales. Their skirts are folded before the story starts, so that it never stops to do it. */
const FOLDS = new Set<Name>(["suraj", "chandan", "maya", "suitor1", "suitor2", "suitor3"]);
const FACE = ["sad", "frown", "worry", "shut", "mouth"] as const;
const copyOf = (r: Reach): Reach => ({ at: r.at.clone(), elbow: r.elbow.clone(), fingers: r.fingers.clone(), palm: r.palm.clone() });
/** The three numbers of each direction, each on its own spring. */
const PARTS = ["at", "elbow", "fingers", "palm"] as const, AXES = ["x", "y", "z"] as const;

/** One arm: where it is, and what it is doing. */
class Arm {
  readonly springs = PARTS.map(() => AXES.map(() => new Spring()));
  aim: HandName = "down";
  was: HandName = "down";
  /** Seconds since it was given something else to do. */
  since = 9;
  flat = 0;
  /** How much it swings with the steps, floats a little, and stresses the words. */
  swings = 1;
  floats = 1;
  stress = 0;
}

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
  /** What the body is doing now. The staging only says what it should be doing. */
  readonly now = { ...CALM };
  private skins: SkinnedMesh[] = [];
  /** Shapes the skirt for kneeling and for lying down, each from 0 to 1. */
  private fold!: (kneel: number, lie: number) => void;
  private hands!: Record<HandName, Reach>;
  private arms = { L: new Arm(), R: new Arm() };
  /** 0 is nobody, 1 is all there. */
  presence = 0;
  target: { x: number; z: number; face: number; pose: Pose; here: boolean; holds?: Held } = { x: 0, z: 0, face: 0, pose: "stand", here: false };
  /** Someone is on his back. */
  carries = false;
  /** A torch on a long pole in his left hand. */
  staff = false;
  /** The one everybody listens to or hears about. This one glances there now and then. */
  watch: Vector3 | null = null;
  /** The story is about this one right now, so he moves as if he were telling it. */
  tells = false;
  /** Fewer small movements, for players who asked for that. */
  calm = false;
  private seed = Math.random() * 10;

  constructor(readonly name: Name, private surfaces: Surfaces, private people: People) {
    const look = LOOKS[name], { shape } = look;
    this.size = look.size ?? 1;
    this.person = new Person(people, shape);
    this.body = this.person.body;
    this.head = this.person.head;
    this.neck = this.person.neck;
    this.hands = Object.fromEntries(Object.entries({ ...HANDS, ...this.pressed() }).map(([key, reach]) => [key, this.person.fit(reach)])) as Record<HandName, Reach>;
    this.dress(look);
    this.adorn(look);
    this.makeHead(look);
    this.equip(look);
    this.head.scale.setScalar(this.size);
    this.body.scale.setScalar(this.size);
    this.root.add(this.body);
    this.root.visible = this.head.visible = false;
    cover([this.root, this.head], this.veil, SHARED, this.dye, this.hangs);
    this.measure();
  }

  /** Two hands that just touch: palm to palm, or over the face. How far apart the wrists are depends on the hand. */
  private pressed(): Record<"palms" | "face", Reach> {
    const { person, people } = this, { shape } = person, { deep, wide } = people.flat(shape, "L"), { marks } = people.person(shape), shoulder = person.joint("upperL"), neck = person.joint("neck");
    const arm = shoulder.distanceTo(person.joint("lowerL")) + person.joint("lowerL").distanceTo(person.joint("handL"));
    // The little fingers meet in front of the nose, and each hand slants back round a cheek and in over the brow, as the head bends.
    const slant = 0.5, back = 0.1, lean = 0.22, across = v(1, 0, 0), nod = POSES.weep.nod, y = marks.nose[1] - 0.015, long = 0.06 * (arm / 0.475);
    const palm = v(-Math.sin(slant), 0, -Math.cos(slant)), out = v(Math.cos(slant), 0, -Math.sin(slant)), fingers = v(0, 1, -back).addScaledVector(out, -lean).normalize(), thumb = out.clone().addScaledVector(fingers, -out.dot(fingers)).normalize();
    const wrist = v(0.001, y, marks.nose[2] + 0.006).addScaledVector(palm, -deep).addScaledVector(thumb, wide - 0.007).addScaledVector(fingers, -long);
    wrist.sub(neck).applyAxisAngle(across, nod).add(neck);
    return {
      palms: { ...HANDS.palms, middle: deep - 0.003 },
      face: { at: wrist.sub(shoulder).divideScalar(arm), elbow: HANDS.face.elbow, fingers: fingers.applyAxisAngle(across, nod), palm: palm.applyAxisAngle(across, nod) },
    };
  }

  private mine<M extends MeshStandardMaterial>(material: M): M {
    this.own.push(material);
    return material;
  }

  /** The skin that shows, and the cloth over the rest. */
  private dress(look: Look) {
    const { person, people, surfaces: s } = this, { shape, cloth } = look, { joints } = people.person(shape), woman = FEMALE.includes(shape);
    const waist = joints.thighL[1] + (woman ? 0.115 : 0.1) * (shape === "child" ? 0.7 : 1), low = woman ? 0.03 : joints.shinL[1] * (shape === "child" ? 0.72 : 0.5);
    const cut = look.top === "bare" ? null : { ...TOPS[look.top], bottom: look.top === "shirt" ? waist - 0.04 : waist + (joints.neck[1] - waist) * 0.36 } as Top;
    if (cut && shape === "child") Object.assign(cut, { neck: 0.075 });
    if (cut && woman) cut.under = { wide: 0.15, slope: SLOPE };
    const covered = cut && inside(people, shape, cut), at = people.at(shape), wide = woman ? 0.15 : look.sash ? 0.1 : 0;
    // Skin under the cloth over the shoulder would poke through it as the arm moves.
    const seen = (i: number) => !wide || at[i * 3] < 0 || at[i * 3 + 1] < joints.upperL[1] - 0.1 || beneath(at[i * 3], at[i * 3 + 1], joints.upperL[1], { wide, slope: SLOPE }) > -0.02;

    const skin = this.mine(new MeshStandardMaterial({ color: skinColour(look.skin), map: people.skins.body, roughness: 0.5, normalMap: bumps(s.skin, 9), normalScale: new Vector2(0.16, 0.16) }));
    const bare = once(`skin ${shape} ${look.top} ${wide}`, () => people.cut(shape, [
      ...people.keep(people.keep(people.index("torso"), i => at[i * 3 + 1] > waist - 0.05 && (!covered || covered(i) < 0.03)), seen, true),
      ...people.keep(people.keep(people.index("arms"), i => !covered || covered(i) < 0.03), seen, true),
      ...people.keep(people.index("legs"), i => at[i * 3 + 1] < low + 0.14),
    ], { still: true, moves: ["gripL", "gripR", "flatL", "flatR"] }));
    this.skins.push(person.wear(bare, skin));
    if (look.many) {
      this.spare = person.spare(["collarL", "upperL", "lowerL", "handL", "collarR", "upperR", "lowerR", "handR"]);
      this.skins.push(person.wear(once(`arms ${shape}`, () => people.cut(shape, people.keep(people.index("arms"), i => !covered || covered(i) < 0.03), { still: true, moves: ["gripL", "gripR", "flatL", "flatR"] })), skin, this.spare.skeleton));
      if (cut) person.wear(top(people, shape, cut, true), this.mine(woven(s, cloth.top, cloth.trim, { band: 0.014 })), this.spare.skeleton);
    }

    const { map, sheen } = dyed(cloth);
    const dye = (this.dye = this.mine(new MeshStandardMaterial({ map, roughnessMap: sheen, metalnessMap: sheen, roughness: 1, metalness: 1, normalMap: bumps(s.weave, 30), normalScale: new Vector2(0.25, 0.25), side: 2 })));
    this.hangs = [waist, low];
    // The inside of the cloth is in its own shade.
    dye.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= vec3(.4, .34, .32);"); };
    const cutSkirt = { kind: woman ? "sari" : "dhoti", top: waist, hem: low } as const, worn = person.wear(skirt(people, shape, cutSkirt), dye);
    this.fold = (...amounts) => {
      if (!worn.geometry.morphAttributes.position) {
        if (!amounts.some(Boolean)) return;
        worn.geometry = folding(people, shape, cutSkirt);
        worn.updateMorphTargets();
      }
      amounts.forEach((amount, i) => (worn.morphTargetInfluences![i] = amount));
    };
    if (FOLDS.has(this.name)) this.fold(1e-4, 0);
    person.attach("hips", mesh(belt(people, shape, waist - 0.015, woman || cloth.necklace ? 0.0065 : 0.009), woman || cloth.necklace ? GOLD : fabric(s, cloth.trim)));
    if (cut) person.wear(top(people, shape, cut), this.mine(woven(s, cloth.top, cloth.trim, { band: woman ? 0.014 : 0.02 })));

    const over = woman ? { wide: 0.15, off: 0.015, folds: 0.004, slope: SLOPE, low: waist - 0.012 } : { wide: 0.1, off: cut ? 0.02 : 0.014, folds: 0.004, slope: SLOPE, low: waist - 0.012 };
    const drape = woman ? cloth.drape : look.sash;
    if (drape) person.wear(sash(people, shape, over), this.mine(woven(s, drape, cloth.trim, { band: 0.02, across: 8, metal: woman ? 0.7 : 0.25, over: woman ? 0.018 : 0.025 })));
    if (cloth.thread) person.wear(sash(people, shape, { wide: 0.012, off: 0.004, slope: 1.05, low: waist - 0.012 }), new MeshStandardMaterial({ color: "#d8cdb0", roughness: 0.8, side: 2 }));

    // Where a head has been.
    const stump = () => mesh(new SphereGeometry(shape === "child" || woman ? 0.041 : 0.049, 24, 12).scale(1, 0.25, 1.05), new MeshStandardMaterial({ color: "#3a0605", roughness: 0.35 }));
    const under = stump(), above = stump();
    above.position.copy(person.joint("neck")).add(v(0, 0.006, -0.004));
    person.attach("neck", above);
    under.position.copy(person.joint("neck")).add(v(0, -0.012, 0));
    person.crown(under);
    this.wounds = { under, above };
    this.open(false, false);
  }

  /** Covers the end of a neck, but only while the head is off, or it would show through the skin. */
  open(head: boolean, body: boolean) {
    this.wounds.under.visible = head;
    this.wounds.above.visible = body;
  }
  private wounds!: { under: Object3D; above: Object3D };

  /** Beads, bangles and anklets. */
  private adorn(look: Look) {
    const { person, people } = this, { shape, cloth } = look, woman = FEMALE.includes(shape), { joints } = people.person(shape);
    if (cloth.necklace) {
      const from = woman ? 0.02 : 0.016, covered = woman ? 0.15 : look.sash ? 0.1 : 0, beads = once(`beads ${shape} ${covered}`, () => {
        const all: BufferGeometry[] = [], base = joints.neck[1] - 0.045;
        // The cloth over the shoulder hides the beads under it.
        const hidden = (x: number, y: number) => covered > 0 && beneath(x, y, joints.upperL[1], { wide: covered, slope: SLOPE }) < -0.004;
        for (const [low, count, size] of [[0.075, 31, 0.0042], [0.135, 43, 0.005], ...(woman ? [[0.215, 57, 0.0042]] : [])] as const) for (let i = 0; i < count; i++) {
          const t = (i / (count - 1)) * 2 - 1, x = t * (0.066 + low * 0.06), y = base - low * (1 - Math.abs(t) ** 2.2), hit = people.touch(shape, ["torso"], v(x, y, 0), v(0, 0, 1));
          if (hit && !hidden(x, y)) all.push(new SphereGeometry(i === (count - 1) / 2 ? size * 2.2 : size, 7, 5).translate(hit.at.x, hit.at.y, hit.at.z + from));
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
    person.crown(new Mesh(once(`head ${shape}`, () => people.cut(shape, whole, { moves: [...MOVES, "nod"], face: true })), skin), true, true);
    person.crown(new Mesh(once(`teeth ${shape}`, () => people.cut(shape, people.index("teeth"), { moves: MOVES, face: true, push: (_, p) => p.add(v(0, 0, -0.0028)) })), new MeshPhysicalMaterial({ color: "#cfc2a6", roughness: 0.3, clearcoat: 0.6 })), true);
    person.crown(new Mesh(once(`tongue ${shape}`, () => people.cut(shape, people.index("tongue"), { moves: MOVES, face: true })), new MeshStandardMaterial({ color: "#6e2620", roughness: 0.45 })), true);
    person.crown(new Mesh(once(`lashes ${shape}`, () => people.cut(shape, people.index("lashes"), { moves: MOVES, face: true })), new MeshStandardMaterial({ color: "#0a0605", roughness: 0.8, side: 2, forceSinglePass: true, transparent: true, opacity: woman ? 0.85 : 0.4 })), true);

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
        if (vEdge < .1 + root * .45) discard;`);
      this.mine(edge);
      const cap = once(`hair ${shape} ${full}`, () => {
        const g = people.cut(shape, people.keep(whole, i => grown[i] > 0, true), {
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
        const y = marks.top[1] - 0.004, z = marks.top[2] - 0.03;
        person.crown(mesh(joined([new SphereGeometry(0.031, 22, 16).scale(1, 0.95, 1).translate(0, y + 0.03, z), new SphereGeometry(0.02, 16, 10).scale(1.1, 0.6, 1.1).translate(0, y + 0.004, z)]), strands));
        person.crown(mesh(new TorusGeometry(0.019, 0.0055, 8, 22).rotateX(Math.PI / 2).translate(0, y + 0.012, z), fabric(s, "#a01c10")));
      }
      if (look.style === "plait") {
        const down = (t: number) => v(Math.sin(t * 5) * 0.008, middle + 0.006 - t * 0.496, back - 0.004 - Math.sin(Math.min(1, t * 1.7) * 2.2) * 0.05);
        // It swings from the back of the head.
        const plait = (this.plait = new Group()), root = down(0);
        const tail = mesh(joined([0, 1, 2].map(k => limb(Array.from({ length: 34 }, (_, i) => {
          const t = i / 33, a = t * 27 + (k * Math.PI * 2) / 3;
          return down(t).add(v(Math.sin(a) * 0.013, 0, Math.cos(a) * 0.008).multiplyScalar(1 - t * 0.55));
        }), t => 0.0125 * (1 - t * 0.6), { sides: 7, rings: 70, tile: 0.06 }))), strands);
        tail.position.sub(root);
        plait.position.copy(root);
        plait.add(tail);
        person.crown(plait);
        person.crown(mesh(joined(Array.from({ length: 11 }, (_, i) => new SphereGeometry(0.0095, 8, 6).translate(Math.sin(i * 0.6 - 3) * 0.05, middle + 0.006 + Math.cos(i * 0.6 - 3) * 0.018, back - 0.012))), new MeshStandardMaterial({ color: "#d9861a", roughness: 0.8 })));
      }
    }

    if (look.crown) person.crown(crown(people, shape), false, true);
    if (look.turban) person.crown(turban(people, shape, look.turban, s), false, true);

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
        extra: { edge: (_, p) => Math.min(cheek + Math.min(0.02, Math.abs(p.x) * 0.22) - p.y, p.y - marks.chin[1] + 0.024 + 0.005 * Math.sin(p.x * 60) * Math.sin(p.z * 45)) },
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
      person.palm("R").add(mesh(limb(points([[0, 0, -0.14], [0.006, 0.006, 0.16], [0, 0, 0.5]]), t => 0.017 + 0.036 * t * t, { sides: 14, rings: 16, gnarl: 0.12, tile: 0.3 }).rotateY(Math.PI), wood));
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
        book: group(...Array.from({ length: 7 }, (_, i) => mesh(new BoxGeometry(0.32, 0.0075, 0.075), paper, (i % 3) * 0.004, i * 0.0095 - 0.012))),
      };
      for (const [key, thing] of Object.entries(things) as [Held, Object3D][]) {
        const shoulder = person.joint("upperL");
        thing.position.set(0, shoulder.y - 0.21, shoulder.z + 0.31);
        thing.visible = false;
        person.attach("chest", thing);
        this.held[key] = thing;
      }
    }
  }

  private veil = veil();
  private dye!: Material;
  private hangs!: [top: number, hem: number];
  private plait: Group | null = null;
  private walker!: Walker;
  private goal: Goal = { x: 0, z: 0, face: 0 };
  private gait: Gait = { tread: false, stay: false, tuck: { L: false, R: false } };
  /** The pose being taken up, the one before it, and for how many seconds. */
  private pose: Pose = "stand";
  private was: Pose = "stand";
  private since = 9;
  private leaving: { x: number; z: number; face: number; drops: boolean } | null = null;
  /** From the ankle to the toes and to the heel, in the body's own metres. */
  private toe = 0.13;
  private heel = 0.05;
  private folded!: Record<Side, ReturnType<Person["legAt"]>>;
  private kneels = 0;
  /** Everybody stands a little differently. */
  private stance = { L: { z: 0, yaw: 0 }, R: { z: 0, yaw: 0 } };

  /** What walking and kneeling need to know about this body. */
  private measure() {
    const { person, people } = this, { shape } = person, at = people.at(shape), ankle = person.joint("footL");
    for (const i of new Set(people.index("legs"))) if (at[i * 3] > 0 && at[i * 3 + 1] < 0.04) {
      this.toe = Math.max(this.toe, at[i * 3 + 2] - ankle.z - 0.03);
      this.heel = Math.max(this.heel, ankle.z - at[i * 3 + 2] - 0.012);
    }
    this.walker = new Walker(this.size, FEMALE.includes(shape));
    this.kneels = person.sink(KNEEL.thigh, KNEEL.shin);
    const legs = (side: Side) => person.legAt(side, KNEEL.thigh, KNEEL.shin, KNEEL.foot, KNEEL.out);
    this.folded = { L: legs("L"), R: legs("R") };
    this.reach = (person.joint("thighL").distanceTo(person.joint("shinL")) + person.joint("shinL").distanceTo(ankle)) * 0.99;
    const ahead = (Math.random() - 0.5) * 0.09;
    this.stance.L = { z: ahead, yaw: 0.04 + Math.random() * 0.12 };
    this.stance.R = { z: -ahead, yaw: -0.04 - Math.random() * 0.12 };
    for (const side of SIDES) this.setArm(side, "down");
  }

  /** Where the pole in his hand touches the ground. It lifts a little with every step. */
  pole(at: Vector3) {
    this.person.palm("L").getWorldPosition(at).setY(0.16 + 0.05 * Math.abs(this.springs.stride.at));
  }

  get moving() {
    return Math.hypot(this.target.x - this.root.position.x, this.target.z - this.root.position.z) > 0.04;
  }

  /** Puts it straight where it should be, for a cut to another place. */
  place() {
    const { x, z, face, here } = this.target;
    this.root.position.set(x, 0, z);
    this.root.rotation.y = face;
    this.presence = here ? 1 : 0;
    this.leaving = null;
    this.settle();
  }

  /** Comes into the story. He burns into view a few steps back and walks to his place, unless he starts on the ground. */
  enter() {
    const { x, z, face, pose } = this.target, low = pose === "fallen" || pose === "kneel", { root } = this;
    if (this.presence > 0.25 && !this.leaving?.drops) { // he had only just started to go
      this.leaving = null;
      return;
    }
    this.leaving = null;
    this.presence = 0;
    const far = Math.hypot(x, z - 2.4) || 1, back = low || this.name === "goddess" ? 0 : 0.62;
    root.position.set(x + (x / far) * back, 0, z + ((z - 2.4) / far) * back);
    root.rotation.y = face;
    this.settle(!low);
  }

  /** Turns away and is gone after two steps. Whoever is on the ground burns away there. */
  private leave() {
    const { x, z } = this.root.position, { now } = this, low = now.flat > 0.1 || now.kneel > 0.3, drops = this.name === "yogi" && this.pose === "bow";
    const far = Math.hypot(x, z - 2.4) || 1, go = low || drops || this.name === "goddess" ? 0 : 0.85, ax = x / far, az = (z - 2.4) / far;
    this.leaving = { x: x + ax * go, z: z + az * go, face: go ? Math.atan2(ax, az) : this.walker.yaw, drops };
  }

  /** A head has just landed on this neck. */
  bump() {
    this.springs.accent.speed += 1.6;
    this.springs.bob.speed -= 0.25;
  }

  /** Takes up the pose at once. */
  private settle(standing = false) {
    const { walker, root, target, now, springs } = this, pose = standing ? "stand" : target.pose, angles = POSES[pose];
    this.pose = this.was = pose;
    this.since = 9;
    this.walking = this.ahead = this.aside = 0;
    walker.place(root.position.x, root.position.z, root.rotation.y, angles.kneel);
    Object.assign(now, { lean: angles.lean, sink: angles.sink, kneel: angles.kneel, nod: angles.nod, flat: angles.flat, twist: angles.twist });
    for (const key of FACE) now[key] = angles[key];
    for (const key of ["lean", "sink", "kneel", "nod", "twist"] as const) springs[key].set(now[key]);
    for (const key of ["bob", "sway", "stride", "pace", "side", "skirtX", "skirtZ", "skirtTurn", "plaitX", "plaitZ", "look", "tilt", "accent", "rise"] as const) springs[key].set(0);
    for (const side of SIDES) this.setArm(side, this.wanted(side));
    this.fresh = true;
  }
  /** The hips have no height yet to move from. */
  private fresh = true;

  private setArm(side: Side, name: HandName) {
    const arm = this.arms[side], reach = this.hands[name];
    arm.aim = arm.was = name;
    arm.since = 9;
    arm.flat = FLAT[name] ?? 0;
    PARTS.forEach((part, i) => AXES.forEach((axis, k) => arm.springs[i][k].set(reach[part][axis])));
  }

  /** Which way each hand goes in this pose, given what it carries. */
  private wanted(side: Side): HandName {
    const { pose, target: { holds } } = this;
    if (holds && !(pose === "raise" && side === "R")) return "under";
    if (this.armed === "club" && side === "R" && (pose === "raise" || pose === "strike")) return pose === "raise" ? "lift" : "blow";
    if (this.armed && side === "R") return pose === "raise" ? "over" : pose === "strike" ? "chop" : pose === "fallen" ? "laid" : this.carries ? "hip" : "guard";
    if (this.staff && side === "L") return "staff";
    if (this.carries && side === "L" && (pose === "stand" || pose === "offer")) return "hook";
    if (pose === "stand" && side === this.gesture && !this.armed) return this.toHeart ? "heart" : "tell";
    if (pose === "stand" && !this.armed && this.rests && this.walker.speed < 0.2 && (this.rests !== "waist" || side === this.hipside)) return this.rests;
    return POSES[pose][side === "L" ? "left" : "right"];
  }

  private springs = {
    lean: new Spring(), sink: new Spring(), kneel: new Spring(), nod: new Spring(), twist: new Spring(),
    /** The height of the hips, how far they are over one foot, and how far the left foot is in front. */
    bob: new Spring(), sway: new Spring(), stride: new Spring(),
    /** His speed as his body feels it: a little late. */
    pace: new Spring(), side: new Spring(),
    skirtX: new Spring(), skirtZ: new Spring(), skirtTurn: new Spring(), plaitX: new Spring(), plaitZ: new Spring(),
    look: new Spring(), tilt: new Spring(), accent: new Spring(), rise: new Spring(),
  };

  /** What a part of the body should do now. It waits its turn, and first moves a little the other way. */
  private due(key: "lean" | "sink" | "nod" | "twist", wait: number): number {
    const to = POSES[this.pose][key], from = POSES[this.was][key];
    return this.since >= wait ? to : from + (from - to) * RHYTHM[this.pose].wind * hump(this.since / wait);
  }

  update(dt: number, time: number, treading: boolean) {
    const { target, root, walker, goal, gait, now, springs } = this;
    if (target.here) this.leaving = null;
    else if (!this.leaving && this.presence > 0) this.leave();
    // They only start to fade once they have turned to go.
    this.gone = this.leaving ? this.gone + dt : 0;
    this.presence = target.here ? Math.min(1, this.presence + dt / COMES) : this.gone < 0.22 ? this.presence : Math.max(0, this.presence - dt / GOES);
    root.visible = this.presence > 0;
    if (!root.visible) return;
    this.veil.shown.value = this.presence;

    // The world can move him along itself, as it does on the path.
    const ax = root.position.x - walker.x, az = root.position.z - walker.z;
    gait.tread = treading && Math.abs(ax) < 1;
    if (gait.tread) {
      walker.vx = ax / dt;
      walker.vz = az / dt;
    } else if (ax || az) {
      walker.shift(ax, az);
    }
    const going = this.leaving ?? target;
    goal.x = going.x;
    goal.z = going.z;
    goal.face = going.face;

    const near = Math.hypot(goal.x - walker.x, goal.z - walker.z) < 0.16, wants = this.leaving ? (this.leaving.drops ? "fallen" : now.flat > 0.5 ? "fallen" : now.kneel > 0.3 ? "kneel" : "stand") : target.pose;
    // Nobody kneels on the way. First he gets there.
    const pose = wants === "kneel" && !near ? "stand" : wants;
    if (pose !== this.pose) {
      this.was = this.pose;
      this.pose = pose;
      this.since = 0;
    }
    this.since += dt;
    this.fall(dt);
    this.genuflect(dt);
    gait.stay = !treading && (now.flat > 0.06 || now.kneel > 0.2 || (pose === "kneel" && near));
    gait.twist = pose === "fallen" && !this.leaving;
    walker.update(dt, goal, gait);
    root.position.set(walker.x, this.hover(dt), walker.z);
    root.rotation.y = walker.yaw;

    const { quick, firm, hips, chest, head } = RHYTHM[pose];
    now.sink = Math.max(0, springs.sink.to(this.due("sink", hips), quick * 0.8, 1, dt));
    now.lean = springs.lean.to(this.due("lean", chest), quick, firm, dt);
    now.twist = springs.twist.to(this.due("twist", chest), quick, firm, dt);
    now.nod = springs.nod.to(this.due("nod", head), quick * 0.9, firm, dt);
    for (const key of FACE) now[key] = damp(now[key], POSES[pose][key], key === "shut" ? 9 : 5, dt);

    this.live(dt, time);
    this.stand(dt, time);
    this.bend(dt, time);
    this.swingArms(dt, time);
    this.trail(dt);
    this.feel(dt, time);
  }
  private gone = 0;

  /** Falls down at the speed a body falls, and gets up more slowly. */
  private fall(dt: number) {
    const { now, springs } = this;
    if (this.pose === "fallen") {
      now.flat = Math.min(1, now.flat + dt / FALL.seconds);
      springs.rise.set(now.flat);
    } else if (now.flat > 0) {
      now.flat = Math.max(0, springs.rise.to(-0.02, 2.9, 1, dt));
    }
  }

  /** One knee goes down, then the other. Getting up, one foot comes forward first. */
  private genuflect(dt: number) {
    const { now, springs, gait: { tuck }, walker: { feet } } = this, down = this.pose === "kneel", { hips } = RHYTHM.kneel;
    tuck.L = down || (tuck.L && now.kneel > 0.45);
    tuck.R = down && (tuck.R || now.kneel > 0.5);
    now.kneel = Math.max(0, springs.kneel.to(down ? (this.since > hips ? 1 : 0) : feet.R.tuck > 0.4 ? now.kneel : 0, 4.4, 1, dt));
    if (now.kneel < 1e-3 && !down) now.kneel = 0;
  }

  /** The goddess comes down out of the air. */
  private hover(dt: number) {
    if (this.name !== "goddess") return 0;
    this.height = this.presence === 1 && !this.leaving ? damp(this.height, 0, 2.6, dt) : this.leaving ? this.height + dt * 0.5 : 0.42;
    return this.height;
  }
  private height = 0;

  private idle = new Sometimes(Math.random, 2.6, 7);
  private glance = new Sometimes(Math.random, 1.3, 4.4);
  private speak = new Sometimes(Math.random, 0.9, 2.4);
  private beat = new Sometimes(Math.random, 0.45, 1.2);
  private blinks = new Sometimes(Math.random, 1.4, 6);
  private dart = new Sometimes(Math.random, 0.5, 2.8);
  private nod = new Sometimes(Math.random, 2.2, 6);
  private rests: HandName | null = null;
  private hipside: Side = "R";
  private leg = Math.random() < 0.5 ? -1 : 1;
  private watching = false;
  private wander = 0;
  private gesture: Side | null = null;
  private toHeart = false;
  private pitch = 0;

  /** The small things that show somebody is alive, each at its own uneven pace. */
  private live(dt: number, time: number) {
    const { walker, springs, watch, now } = this, { accent } = springs;
    if (this.idle.due(time)) {
      this.leg = -this.leg;
      // Now and then he finds another way to stand, with his weight on the leg below that hand.
      if (Math.random() < 0.6) this.rests = this.calm || this.name === "goddess" ? null : RESTS[Math.floor(Math.random() * RESTS.length)];
      this.hipside = this.leg > 0 ? "L" : "R";
    }
    if (this.nod.due(time) && watch && !this.tells && !this.calm && now.flat < 0.1) accent.speed += 0.7 + Math.random() * 0.5;
    if (this.glance.due(time)) {
      this.watching = Math.random() < 0.68;
      this.wander = (Math.random() - 0.5) * (this.calm ? 0.1 : 0.34);
    }
    const talks = this.tells && !this.calm && walker.speed < 0.3;
    if (this.speak.due(time)) {
      this.gesture = !talks || Math.random() < 0.3 ? null : Math.random() < 0.6 ? "R" : "L";
      this.toHeart = Math.random() < 0.3;
    }
    if (!talks) this.gesture = null;
    if (this.beat.due(time) && talks) accent.speed += 0.5 + Math.random() * 0.7;
    accent.to(0, 9, 0.5, dt);

    // The head turns before the body does.
    let yaw = limit(between(walker.yaw, walker.heading), 0.7), pitch = 0;
    if (Math.abs(yaw) < 0.25 && walker.speed < 0.5) {
      yaw += this.wander;
      if (watch && this.watching) {
        const dx = watch.x - walker.x, dz = watch.z - walker.z, there = between(walker.yaw, Math.atan2(dx, dz)), far = Math.hypot(dx, dz);
        if (far > 0.3 && Math.abs(there) < 2) {
          yaw = limit(there, 0.62);
          pitch = -limit(Math.atan2(watch.y - this.eyeLine(), far), 0.3);
        }
      }
    }
    // A hidden or bowed face stays where it is, and the King has someone's head beside his own.
    const free = (1 - now.flat) * (1 - now.sad * 0.95) * (1 - 0.6 * now.kneel) * (this.pose === "bow" || this.pose === "pray" ? 0.3 : 1) * (this.carries ? 0.16 : 1);
    this.pitch = pitch * free;
    springs.look.to(yaw * free, 7, 0.88, dt);
    springs.tilt.to(this.pitch, 7, 0.88, dt);
  }
  private eyeLine() {
    return (this.people.person(this.person.shape).eye[1] - this.now.kneel * this.kneels) * this.size;
  }

  private hip = v(0, 0, 0);
  private spin = new Quaternion();
  private part = new Quaternion();
  private undo = new Quaternion();
  private spot = v(0, 0, 0);
  private knee = v(0, 0, 0);
  private ankles = { L: v(0, 0, 0), R: v(0, 0, 0) };
  private soles = { L: new Quaternion(), R: new Quaternion() };

  /** Where a foot is, seen from the body, in the body's own metres. */
  private footing(side: Side) {
    const { walker, size, person, folded, now } = this, f = walker.feet[side], at = this.ankles[side], turned = this.soles[side], rest = person.joint(`foot${side}`), { ankle, foot } = folded[side], own = this.stance[side];
    const cos = Math.cos(f.roll), sin = Math.sin(f.roll), still = (1 - f.tuck) * (1 - now.kneel) * smooth(0.7, 1, f.wide);
    // It rolls over the toes when the heel is up, and over the heel when the toes are up.
    const pivot = f.roll > 0 ? this.toe : -this.heel;
    at.set(rest.x * f.wide * (1 - 0.14 * still), rest.y * cos + pivot * sin + f.up / size, rest.z + pivot + rest.y * sin - pivot * cos + own.z * still);
    turned.setFromAxisAngle(UP, own.yaw * still).multiply(this.part.setFromAxisAngle(ACROSS, f.roll));
    if (f.tuck > 0) {
      const up = at.y;
      at.lerp(ankle, f.tuck);
      at.y = up + (ankle.y - this.kneels - rest.y) * f.tuck;
      turned.slerp(foot, f.tuck);
    }
    const yaw = f.yaw - walker.yaw, dx = (f.x - walker.x) / size, dz = (f.z - walker.z) / size, c = Math.cos(walker.yaw), s = Math.sin(walker.yaw);
    at.applyAxisAngle(UP, yaw);
    at.x += dx * c - dz * s;
    at.z += dx * s + dz * c;
    turned.premultiply(this.part.setFromAxisAngle(UP, yaw));
    return at;
  }

  /** Puts the hips over the feet, and bends the legs to reach the ground. */
  private stand(dt: number, time: number) {
    const { walker, person, now, springs, size, hip, body, carries } = this, { feet } = walker, rest = person.joint("hips"), u = now.flat, up = 1 - smooth(0, 0.3, u);
    const left = this.footing("L"), right = this.footing("R"), walking = (this.walking = damp(this.walking, Math.min(1, walker.speed / 0.7), 14, dt));
    const c = Math.cos(walker.yaw), s = Math.sin(walker.yaw), ahead = (this.ahead = damp(this.ahead, walker.vx * s + walker.vz * c, 14, dt)), aside = (this.aside = damp(this.aside, walker.vx * c - walker.vz * s, 14, dt));
    const felt = springs.pace.to(ahead, 5, 1, dt), feltSide = springs.side.to(aside, 5, 1, dt);

    // The weight goes over whichever foot is on the ground, and shifts now and then when he only stands.
    const over = feet.L.step < 1 ? -1 : feet.R.step < 1 ? 1 : 0, low = Math.max(now.kneel, now.sink);
    const sway = springs.sway.to(over ? over * (carries ? 0.042 : 0.03) : walking > 0.3 ? 0 : this.leg * 0.03 * (1 - low), over ? 8 : 3.2, 0.9, dt) * up;
    const stride = springs.stride.to((left.z - right.z) * walking * (1 - now.kneel), 11, 1, dt);

    const burden = carries ? 0.05 + 0.03 * walking : 0;
    const pitch = up * (0.035 * felt + 0.1 * (ahead - felt) + now.lean * 0.3 + burden * 0.6 - now.kneel * now.lean * 0.3);
    const back = LIES * FALL.back(u) + 0.3 * FALL.fold(u), roll = up * (sway * 1.05 - 0.05 * (aside - feltSide));
    this.spin.setFromAxisAngle(UP, -stride * 0.17 * up).multiply(this.part.setFromAxisAngle(ACROSS, pitch + back)).multiply(this.part.setFromAxisAngle(AHEAD, roll));

    hip.set(sway, 0, rest.z - now.lean * 0.1 * up);
    const bent = person.sink(-now.sink * 1.05, now.sink * 1.95), high = rest.y - 0.013 - burden * 0.5 - (bent + (this.kneels - bent) * now.kneel) + Math.sin(time * 1.7 + this.seed) * 0.0015 * up;
    let most = high;
    for (const side of SIDES) {
      const f = feet[side], at = this.ankles[side];
      if (f.tuck > 0.02 || u > 0) continue;
      const o = this.spot.copy(person.joint(`thigh${side}`)).sub(rest).applyQuaternion(this.spin), dx = at.x - hip.x - o.x, dz = at.z - hip.z - o.z;
      // A foot in the air holds nothing back.
      most = Math.min(most, at.y - o.y + Math.sqrt(Math.max(0.01, this.reach ** 2 - dx * dx - dz * dz)) + Math.min(f.step, 1 - f.step) * 0.4);
    }
    if (this.fresh) springs.bob.set(most);
    this.fresh = false;
    if (walker.landed !== this.heard) springs.bob.speed -= (carries ? 0.2 : 0.07) * walking;
    this.heard = walker.landed;
    hip.y = Math.min(springs.bob.to(most, carries ? 15 : 20, 1, dt), most + 0.045);

    if (u > 0) {
      // Lying down, the hips are where the whole body would be if it had tipped over like a plank.
      const drop = FALL.hips(u), cos = Math.cos(LIES), sin = Math.sin(LIES);
      hip.y += (rest.y * cos - rest.z * sin + 0.13 - hip.y) * drop;
      hip.z += (rest.y * sin + rest.z * cos + 0.8 - hip.z) * drop;
    }
    body.quaternion.copy(this.spin);
    body.position.copy(this.spot.copy(rest).applyQuaternion(this.spin).negate().add(hip)).multiplyScalar(size);

    this.undo.copy(this.spin).invert();
    const out = FALL.feet(u);
    for (const side of SIDES) {
      const at = this.spot.copy(this.ankles[side]).sub(hip).applyQuaternion(this.undo).add(rest), turned = this.part.copy(this.undo).multiply(this.soles[side]), { tuck, yaw } = feet[side], { knee } = this, way = side === "L" ? 1 : -1;
      if (out > 0) {
        at.lerp(person.joint(`foot${side}`), out);
        turned.slerp(STILL, out);
      }
      const turnedOut = limit(between(walker.yaw, yaw), 0.6) * (1 - tuck);
      knee.set(0.1 * way * (1 - tuck) + Math.sin(turnedOut * 0.4), 0, Math.cos(turnedOut * 0.4)); // the skirt follows the knees
      if (tuck > 0) knee.lerp(this.spot2.copy(this.folded[side].knee).sub(person.joint(`thigh${side}`)), tuck * 0.5);
      person.plant(side, at, turned, knee);
    }
    this.fold(now.kneel, smooth(0.35, 0.95, u));
  }
  private spot2 = v(0, 0, 0);
  /** How fast he goes, without the sudden first moment. */
  private walking = 0;
  private ahead = 0;
  private aside = 0;
  private heard = 0;
  /** The length of a leg, nearly straight. */
  private reach = 0;

  /** The back, chest and head follow the hips, a little later each. */
  private bend(dt: number, time: number) {
    const { now, springs, person: { bones }, person, carries } = this, alive = 1 - smooth(0.2, 0.9, now.flat), { seed } = this;
    const breath = (this.breath = Math.sin(time * (1.55 + (seed % 1) * 0.35) + seed) * alive);
    // Sobs come in fits, and nobody cries in time with anybody else.
    const fit = 0.6 + 0.4 * Math.sin(time * 1.3 + seed * 5);
    this.sob = damp(this.sob, this.pose === "weep" && this.since > 0.5 ? 1 : 0, 3, dt);
    const sob = (this.shake = (Math.sin(time * 9 + seed * 3) * 0.5 + Math.sin(time * 5.3 + seed) * 0.5) * fit * this.sob);
    const load = (this.load = damp(this.load, carries ? 0.13 : 0, 4, dt)), sway = springs.sway.at, stride = springs.stride.at, quiet = (1 - now.flat) * (carries ? 0.3 : 1);
    const bent = now.lean * (0.7 + 0.3 * now.kneel) + load + breath * 0.006 + sob * 0.022, twist = now.twist + (stride * 0.36 + springs.look.at * 0.2) * quiet + drift(time * 0.6, seed) * 0.02 * alive * quiet, side = -sway * 1.5 * quiet;
    bones.spine.rotation.set(bent * 0.6, twist * 0.45, side * 0.5 + breath * 0.004);
    bones.chest.rotation.set(bent * 0.4 + breath * 0.01, twist * 0.55, side * 0.5);
    const level = -limit(springs.pace.at * 0.03 * quiet, 0.05);
    bones.neck.rotation.set(
      now.nod - now.flat * 0.05 + breath * 0.008 + sob * 0.025 + springs.tilt.at + springs.accent.at + level,
      springs.look.at * 0.85 - now.twist * 0.7 - stride * 0.19 * quiet,
      drift(time * 0.8, seed + 2) * 0.03 * alive * (1 - now.sad) + load * 1.1,
    );
    person.face("nod", bones.neck.rotation.x);
  }
  private breath = 0;
  private shake = 0;
  private sob = 0;
  private load = 0;

  private swing = copyOf(HANDS.down);
  private pull = new Pull();

  private swingArms(dt: number, time: number) {
    const { person, now, springs, swing: s, arms, target } = this, alive = 1 - now.flat, { quick, firm, hands, wind } = RHYTHM[this.pose], stride = springs.stride.at;
    for (const side of SIDES) {
      const arm = arms[side], name = this.wanted(side), way = side === "L" ? 1 : -1;
      if (name !== arm.aim) {
        arm.was = arm.aim;
        arm.aim = name;
        arm.since = 0;
      }
      arm.since += dt;
      // Two hands that touch move together. Otherwise one is always a little ahead.
      const touching = name === "palms" || name === "face", wait = hands + (touching || this.since > 2 ? 0 : side === "R" ? 0 : 0.07);
      const waits = arm.since < wait, to = this.hands[name], from = this.hands[arm.was], other = waits ? wind * hump(arm.since / wait) : 0;
      this.pull.set(quick * (this.since > 2 ? 0.9 : 1.15), touching ? 1 : firm, dt);
      for (let i = 0; i < PARTS.length; i++) {
        const part = PARTS[i], values = arm.springs[i];
        for (let k = 0; k < 3; k++) {
          const axis = AXES[k], goal = waits ? from[part][axis] + (from[part][axis] - to[part][axis]) * (i ? 0 : other) : to[part][axis];
          s[part][axis] = this.pull.move(values[k], goal);
        }
      }
      // Halfway between pointing up and down, the fingers point forwards.
      s.fingers.z += Math.max(0, 0.6 - s.fingers.length());
      arm.swings = damp(arm.swings, name === "down" ? 1 : touching ? 0 : 0.12, 7, dt);
      arm.floats = damp(arm.floats, touching || this.carries || target.holds ? 0 : 1, 7, dt);
      arm.stress = damp(arm.stress, name === "tell" || name === "heart" || name === "give" ? 1 : 0, 7, dt);
      const floats = arm.floats * alive;
      s.at.z += floats * drift(time * 0.8, this.seed + way * 3) * 0.014 - way * stride * 0.42 * arm.swings;
      s.at.x += floats * drift(time * 0.9, this.seed + way) * 0.012;
      s.at.y += Math.abs(stride) * 0.05 * arm.swings + this.breath * 0.006 + this.shake * 0.012 + springs.accent.at * (side === "L" ? 0.8 : 1) * arm.stress;
      person.reach(side, s);
      const holding = side === "R" && this.armed !== null;
      person.grip(side, holding || name === "staff" ? 1 : name === "down" ? 0.28 + 0.1 * drift(time * 0.7, this.seed - way) : touching ? 0 : 0.08);
      arm.flat = damp(arm.flat, holding ? 0 : FLAT[name] ?? 0, 6, dt);
      for (const m of this.skins) m.morphTargetInfluences![m.morphTargetDictionary![side === "L" ? "flatL" : "flatR"]] = arm.flat;
      if (this.spare) this.spareArm(side, way, time, dt);
    }
    for (const key in this.held) {
      const thing = this.held[key as Held]!, size = damp(thing.scale.x, key === target.holds ? 1 : 0.001, 9, dt);
      thing.visible = size > 0.02;
      thing.scale.setScalar(this.presence < 0.1 && key === target.holds ? 1 : size);
    }
  }

  private lifted = 0;
  /** The goddess's upper arms float, one a little behind the other. */
  private spareArm(side: Side, way: number, time: number, dt: number) {
    const { swing: s, spare } = this;
    if (side === "L") this.lifted = damp(this.lifted, this.pose === "raise" ? 0.25 : 0, 3, dt);
    s.at.set(0.78 + Math.sin(time * 0.8 + way) * 0.02, 0.36 + this.lifted + Math.sin(time * 1.1 + way * 0.7) * 0.03, 0.22);
    s.elbow.set(0.4, -1, -0.2);
    s.fingers.set(0.15, 1, 0.12);
    s.palm.set(-0.1, 0, 1);
    spare!.bones[`collar${side}`].rotation.set(0, way * 0.35, way * -0.12);
    this.person.reach(side, s, spare!.bones);
  }

  /** The skirt and the plait come after the body, and swing on when it stops. */
  private trail(dt: number) {
    const { walker, springs, plait, veil: { sway } } = this, c = Math.cos(walker.yaw), s = Math.sin(walker.yaw), still = (1 - this.now.flat) * (1 - this.now.kneel);
    const ahead = walker.vx * s + walker.vz * c, aside = walker.vx * c - walker.vz * s, turning = walker.turning;
    sway.value.set(springs.skirtX.to(-aside * 0.03, 7.5, 0.35, dt) * still, springs.skirtTurn.to(-turning * 0.035, 7, 0.35, dt) * still, springs.skirtZ.to(-ahead * 0.028, 7.5, 0.35, dt) * still);
    if (!plait) return;
    const looks = springs.look.speed + turning;
    plait.rotation.x = springs.plaitX.to(limit(ahead * 0.14, 0.3), 6, 0.3, dt) * still - 0.6 * springs.tilt.at;
    plait.rotation.z = springs.plaitZ.to(limit(-aside * 0.16 + looks * 0.07, 0.35), 5.5, 0.28, dt) * still;
  }

  private feel(dt: number, time: number) {
    const { now, person, springs } = this;
    // A blink closes faster than it opens, and some come in pairs.
    if (this.blinks.due(time)) this.blinked = Math.random() < 0.2 ? -0.26 : 0;
    this.blinked += dt;
    const lid = (t: number) => smooth(0, 0.07, t) * (1 - smooth(0.09, 0.22, t));
    person.face("blink", Math.max(lid(this.blinked), lid(this.blinked + 0.26), now.shut));
    person.face("open", now.mouth * (0.35 + this.shake * 0.25));
    person.face("part", now.mouth * 0.5);
    person.face("sad", now.sad * 0.8);
    person.face("frown", now.frown);
    person.face("worry", now.worry);
    // Eyes dart, and get to a place before the head does.
    if (this.dart.due(time)) this.darted = (Math.random() - 0.5) * (this.calm ? 0.12 : 0.3);
    const ahead = limit(springs.look.speed * 0.12, 0.3);
    for (const eye of this.eyes) {
      eye.rotation.y = damp(eye.rotation.y, this.darted + ahead, 26, dt);
      eye.rotation.x = damp(eye.rotation.x, this.pitch * 0.4, 20, dt);
    }
  }
  private blinked = 9;
  private darted = 0;

  /** Lights up the one the player is pointing at, or the one speaking. */
  glow(amount: number) {
    for (const material of this.own) material.emissive.setRGB(0.2 * amount, 0.075 * amount, 0.012 * amount);
  }
}
