import { BufferAttribute, Color, ConeGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, SkinnedMesh, SphereGeometry, TorusGeometry, Vector2, Vector3 } from "three";
import type { Mouth } from "../../lib/lips";
import { belt, hem, skirt } from "./cloth";
import { paint } from "./paint";
import { skinColour, type Move, type People } from "./people";
import { damp, Person, type Reach } from "./person";
import { dice, limb, mesh, v, type Path } from "./shape";
import { GOLD, group, joined, locks } from "./stuff";
import { bumps, fabric, type Surfaces } from "./surfaces";

/** A dead man's eye, lit from inside. The pupil is a slit. */
const eyeball = () => paint(256, 128, pen => {
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, 256, 128);
  const g = pen.createRadialGradient(64, 64, 4, 64, 64, 40);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.55, "#d9722a");
  g.addColorStop(0.7, "#5a1608");
  g.addColorStop(0.8, "#b99a78");
  g.addColorStop(1, "#8d7458");
  pen.fillStyle = g;
  pen.fillRect(0, 0, 256, 128);
  pen.fillStyle = "#000";
  pen.beginPath();
  pen.ellipse(64, 64, 4.5, 15, 0, 0, 7);
  pen.fill();
});

const SHAPE = "ghost", MOVES: Move[] = ["open", "part", "round", "wide", "smile", "sad", "blink", "frown", "worry"];
const ACROSS = v(1, 0, 0);
export type Mode = "hang" | "ride" | "fly" | "stand";
const reach = (at: Path[number], elbow: Path[number], fingers: Path[number], palm: Path[number], middle?: number): Reach => ({ at: v(...at), elbow: v(...elbow), fingers: v(...fingers), palm: v(...palm), middle });
const ARMS: Record<Mode, Reach> = {
  hang: reach([0.3, 0.86, 0.22], [1, 0, -0.5], [0.1, 1, 0.25], [-0.3, 0, 1]),
  ride: reach([0, 0, 0.7], [0.5, 1, 0], [-0.4, -0.8, 0.3], [0, -0.2, -1]), // replaced by HOLD
  fly: reach([0.55, 0.7, 0.35], [1, 0, -0.4], [0.3, 1, 0.3], [-0.2, -0.3, 1]),
  stand: reach([0.24, -0.42, 0.66], [1, -0.4, -0.3], [-0.1, 0.45, 1], [-0.35, -0.6, 0.6]),
};
/** Thigh, shin and foot, in radians, and how far apart the legs are. */
const LEGS: Record<Mode, [number, number, number, number]> = { hang: [0.02, 0.05, 0.5, 0.02], ride: [-1.2, 1.45, 0.4, 0.5], fly: [0.35, 0.6, 0.7, 0.08], stand: [-0.22, 0.42, -0.2, 0.06] };

/** How he holds on to the King. Found by measuring where the two bodies touch, so that neither goes through the other. */
export const HOLD = {
  at: [0.051, 0.47, -0.235], turn: [0.036, 0, -0.05], spine: 0.457, chest: 0.252, neck: [-0.595, 0.22, -0.549],
  L: { hand: [-0.241, -0.108, 0.816], elbow: [0.691, 0.707, 0.546], fingers: [0.4, -0.4, 0.22], palm: [0, -0.1, -1], leg: [-0.903, 1.345, 0.3, 0.151] },
  R: { hand: [0.019, -0.062, 0.93], elbow: [1.303, 0.335, 0.551], fingers: [-0.052, -0.575, 0.475], palm: [0, -0.1, -1], leg: [-0.908, 1.286, 0.3, 0.66] },
};

/** Thin, ash-grey and always amused. His origin is at his feet, so he can hang from them. */
export class BetaalDoll {
  readonly root = new Group();
  readonly head: Group;
  private person: Person;
  private hair: { lock: Group; seed: number; axis: Vector3 }[] = [];
  private lift = 0;
  private rag: SkinnedMesh;
  readonly eyes: MeshBasicMaterial;
  private balls: Mesh[] = [];
  private mouth: Mouth = { open: 0, round: 0, wide: 0 };
  /** Set from the sound while he speaks. */
  readonly speech: Mouth = { open: 0, round: 0, wide: 0 };
  private arms: { L: Reach; R: Reach };
  private legs = { L: [...LEGS.hang], R: [...LEGS.hang] };
  private lean = [0, 0, 0];

  constructor(s: Surfaces, people: People) {
    const person = (this.person = new Person(people, SHAPE)), { eye, ball, marks, tips, joints } = people.person(SHAPE), at = people.at(SHAPE);
    this.head = person.head;
    this.root.add(person.body);
    person.neck.add(this.head);
    this.arms = { L: person.fit(ARMS.hang), R: person.fit(ARMS.hang) };

    const ash = (map: MeshStandardMaterial["map"], tile: number) => new MeshStandardMaterial({
      map, color: skinColour("#87908a"), roughness: 0.52, normalMap: bumps(s.corpse, tile), normalScale: new Vector2(0.28, 0.28), emissive: "#050f0d",
    });
    // Skin over bones: ribs in front, a spine behind, and very little in between.
    const chest = joints.upperL[1], body = people.cut(SHAPE, [...people.index("torso"), ...people.index("arms"), ...people.index("legs")], {
      push: (i, p, n) => {
        const up = p.y - chest, away = Math.abs(Math.atan2(p.x, p.z)), trunk = Math.max(0, 1 - 1.6 * people.weightOn(i, "upperL", "upperR", "lowerL", "lowerR", "neck"));
        const cage = Math.min(1, Math.max(0, (up + 0.36) / 0.05)) * Math.min(1, Math.max(0, (-0.03 - up) / 0.05)) * trunk;
        const rib = Math.sin((p.y + Math.cos(away * 0.9) * 0.05) * 122) * (away > 2.6 ? 0.2 : Math.min(1, away / 0.25)), belly = Math.exp(-(((up + 0.42) / 0.07) ** 2)) * Math.max(0, Math.cos(away)) * trunk;
        return p.addScaledVector(n, cage * (0.0055 * rib - 0.002) - belly * 0.03);
      },
    });
    // Points were split along the seams of the skin's picture, so average them again.
    body.computeVertexNormals();
    const same = new Map<string, number[]>(), pos = body.attributes.position, normal = body.attributes.normal, sum = v(0, 0, 0), one = v(0, 0, 0);
    for (let i = 0; i < pos.count; i++) {
      const key = `${pos.getX(i).toFixed(4)} ${pos.getY(i).toFixed(4)} ${pos.getZ(i).toFixed(4)}`;
      same.set(key, [...(same.get(key) ?? []), i]);
    }
    for (const twins of same.values()) {
      sum.set(0, 0, 0);
      for (const i of twins) sum.add(one.fromBufferAttribute(normal, i));
      sum.normalize();
      for (const i of twins) normal.setXYZ(i, sum.x, sum.y, sum.z);
    }
    person.wear(body, ash(s.corpse.map, 6));

    // What is left of a red burial cloth.
    const waist = joints.thighL[1] + 0.07, rag = skirt(people, SHAPE, { kind: "dhoti", top: waist, hem: 0.6 }).clone(), torn = rag.attributes.position;
    rag.setAttribute("edge", new BufferAttribute(Float32Array.from({ length: torn.count }, (_, i) => {
      const a = Math.atan2(torn.getX(i), torn.getZ(i));
      return torn.getY(i) - 0.615 - 0.13 * Math.abs(Math.sin(a * 2.6 + 1) * Math.sin(a * 1.1)) - 0.06 * Math.abs(Math.sin(a * 13)) - 0.02 * Math.sin(a * 41);
    }), 1));
    // Upside down it falls towards his chest, as cloth would.
    rag.morphTargetsRelative = true;
    rag.morphAttributes.position = [new BufferAttribute(Float32Array.from({ length: torn.count * 3 }, (_, k) => {
      const i = Math.floor(k / 3), drop = waist - torn.getY(i);
      return k % 3 === 1 ? drop * 1.9 : k % 3 === 2 ? drop * 0.1 : 0;
    }), 3)];
    // Under it, a cloth wound tight.
    const loin = (i: number) => Math.min(at[i * 3 + 1] - joints.thighL[1] + 0.1 - 0.75 * Math.max(0, Math.abs(at[i * 3]) - 0.03), waist - at[i * 3 + 1]);
    person.wear(people.cut(SHAPE, people.keep([...people.index("torso"), ...people.index("legs")], i => loin(i) > -0.03), { extra: { edge: loin }, push: (_, p, n) => p.addScaledVector(n, 0.005) }), hem(fabric(s, "#3d0c0a", { side: 2, normalMap: bumps(s.weave, 40), normalScale: new Vector2(0.12, 0.12) })));
    this.rag = person.wear(rag, hem(fabric(s, "#5c120f", { side: 2, roughness: 0.95, normalMap: bumps(s.weave, 14) })));
    person.attach("hips", mesh(belt(people, SHAPE, waist - 0.01, 0.011), fabric(s, "#3d0c0a")));

    const nail = new MeshPhysicalMaterial({ color: "#3a3226", roughness: 0.3, clearcoat: 0.6 });
    for (const side of ["L", "R"] as const) {
      const way = side === "L" ? 1 : -1, claws = tips.map(([x, y, z, dx, dy, dz]) => {
        const m = group(), to = v(dx * way, dy, dz).normalize();
        m.quaternion.setFromUnitVectors(v(0, 1, 0), to);
        m.position.set(x * way, y, z).addScaledVector(to, 0.01);
        m.updateMatrix();
        return new ConeGeometry(0.0052, 0.036, 7).applyMatrix4(m.matrix);
      });
      person.attach(`hand${side}`, mesh(joined(claws), nail));
    }

    const whole = people.index("head"), face = (part: "head" | "teeth" | "tongue") => people.cut(SHAPE, people.index(part), { moves: MOVES, face: true, push: part === "teeth" ? (_, p) => p.add(v(0, 0, -0.0015)) : undefined });
    person.crown(new Mesh(face("head"), ash(people.skins.old, 3.4)), true, true);
    const ivory = new MeshPhysicalMaterial({ color: "#a8925f", roughness: 0.35, clearcoat: 0.5 });
    person.crown(new Mesh(face("teeth"), ivory), true);
    person.crown(new Mesh(face("tongue"), new MeshStandardMaterial({ color: "#3a1014", roughness: 0.4 })), true);
    const [, my, mz] = marks.mouth;
    person.crown(mesh(joined([1, -1].map(side => new ConeGeometry(0.0032, 0.017, 8).rotateX(Math.PI).translate(side * 0.0125, my + 0.001, mz - 0.0125))), ivory));

    this.eyes = new MeshBasicMaterial({ color: new Color(1.9, 0.95, 0.2), map: eyeball() });
    for (const side of [1, -1]) {
      const pupil = new Mesh(new SphereGeometry(ball * 0.985, 28, 20), this.eyes), socket = group(pupil);
      socket.position.set(eye[0] * side, eye[1], eye[2]);
      person.crown(socket);
      this.balls.push(pupil);
      const ring = mesh(new TorusGeometry(0.0125, 0.0018, 8, 22), GOLD, side * marks.lobe[0], marks.lobe[1] - 0.012, marks.lobe[2]);
      ring.rotation.y = 0.5;
      person.crown(ring);
    }

    // Thin hair stuck to the skull, and long wild locks.
    const black = new MeshStandardMaterial({ color: "#17120f", roughness: 0.6, map: s.hair.map, normalMap: s.hair.normalMap, side: 2 }), grown = people.hair(false);
    const cap = people.cut(SHAPE, people.keep(whole, i => grown[i] > 0, true), {
      face: true, extra: { edge: i => (grown[i] / 255) * Math.min(1, Math.max(0, (0.075 - at[i * 3 + 2]) / 0.05)) }, push: (i, p, n) => p.addScaledVector(n, 0.0008 + (grown[i] / 255) * 0.005),
    });
    person.crown(new Mesh(cap, hem(black.clone(), "", "", "if (vEdge < .15 + .8 * fract(sin(floor(vMapUv.x * 900.) * 12.99) * 43758.5)) discard;")));
    const roll = dice(11), middle = v(0, eye[1] + 0.045, 0.012);
    for (let i = 0; i < 46; i++) {
      const a = Math.PI * (0.32 + (i / 45) * 1.36), sin = Math.sin(a), cos = Math.cos(a), hit = people.touch(SHAPE, ["head"], v(0, middle.y + (roll() - 0.4) * 0.06, middle.z), v(sin, 0.1, cos));
      if (!hit) continue;
      const long = 0.2 + roll() * 0.27, out = 0.02 + roll() * 0.055, bend = (roll() - 0.5) * 0.06, lock = new Group();
      lock.position.copy(hit.at);
      const path: Path = [[0, 0, 0], [sin * out, -0.035, cos * out], [sin * out * 1.25 + cos * bend, -long * 0.5, cos * out * 1.25 - sin * bend], [sin * out * 0.9 - cos * bend, -long, cos * out * 0.9 + sin * bend]];
      lock.add(mesh(locks([path], 0.0021, 9, 0.0085, i + 1), black));
      person.crown(lock);
      this.hair.push({ lock, seed: i * 1.7, axis: new Vector3(-cos, 0, sin) });
    }
    // Wiry brows and a few long hairs on the chin.
    const wires = [1, -1].flatMap(side => Array.from({ length: 26 }, (_, i) => {
      const t = i / 25, hit = people.touch(SHAPE, ["head"], v(side * (0.012 + t * 0.036), eye[1] + 0.0125 + Math.sin(t * 2.6) * 0.006, 0), v(0, 0, 1));
      const p = hit?.at ?? middle, up = 0.007 + 0.014 * t;
      return limb([p, p.clone().add(v(side * 0.006, up * 0.5, 0.006)), p.clone().add(v(side * (0.014 + t * 0.012), up, 0.003 - t * 0.008))], u => 0.0008 * (1 - u * 0.8), { sides: 4, rings: 6 });
    }));
    person.crown(mesh(joined(wires), black));
  }

  /** Where the player is pointing, from -1 to 1. He watches it. */
  readonly gaze = new Vector2();

  update(dt: number, time: number, mode: Mode) {
    const { person, mouth, speech, gaze } = this, { bones } = person;
    for (const key of ["open", "round", "wide"] as const) mouth[key] = damp(mouth[key], speech[key], 28, dt);
    // The jaw opens a little too far for a living man.
    person.face("open", mouth.open * 1.15);
    person.face("part", Math.min(1, 0.12 + mouth.open * 0.7));
    person.face("round", mouth.round);
    person.face("wide", mouth.wide * 0.8);
    person.face("smile", 0.5 * (1 - mouth.round));
    person.face("frown", 0.75 + mouth.open * 0.25);
    person.face("blink", Math.sin(time * 0.55) > 0.993 ? 1 : 0.06);

    const nod = (mode === "ride" ? 0.02 : mode === "hang" ? -0.2 : 0) + Math.sin(time * 1.1) * 0.05 + mouth.open * 0.05 + gaze.y * 0.3, look = Math.sin(time * 0.7) * 0.12 - gaze.x * 0.55, tilt = Math.sin(time * 0.9 + 1) * 0.12;
    const riding = mode === "ride";
    HOLD.neck.forEach((to, i) => { this.lean[i] = damp(this.lean[i], riding ? to : 0, 5, dt); });
    // On the King's back he keeps his head beside the King's, not through it.
    bones.neck.rotation.set(nod + this.lean[0], look * (riding ? 0.35 : 1) + this.lean[1], tilt * (riding ? 0.25 : 1) + this.lean[2]);
    for (const ball of this.balls) ball.rotation.set(gaze.y * 0.25, -gaze.x * 0.3 + Math.sin(Math.floor(time * 0.6) * 9.7) * 0.1, 0);
    // Upside down, his hair falls the other way.
    this.lift = damp(this.lift, mode === "hang" ? 2.85 : mode === "fly" ? 1.2 : 0, 4, dt);
    this.rag.morphTargetInfluences![0] = Math.min(1, this.lift / 2.85);
    for (const { lock, seed, axis } of this.hair) lock.quaternion.setFromAxisAngle(axis, this.lift + Math.sin(time * 1.6 + seed) * 0.07).premultiply(this.back);

    this.sweep = damp(this.sweep, riding ? 0.12 : 0, 4, dt);
    this.back.setFromAxisAngle(ACROSS, this.sweep);

    const breath = Math.sin(time * 1.3);
    bones.spine.rotation.x = damp(bones.spine.rotation.x, mode === "stand" ? 0.2 : riding ? HOLD.spine : 0, 5, dt);
    bones.chest.rotation.x = damp(bones.chest.rotation.x, (mode === "stand" ? 0.22 : riding ? HOLD.chest : -0.05) + breath * 0.012, 5, dt);
    const t = 1 - Math.exp(-5 * dt);
    for (const side of ["L", "R"] as const) {
      const way = side === "L" ? 1 : -1, sway = Math.sin(time * 1.4 + way) * (riding ? 0.004 : 0.035), have = this.arms[side], legs = this.legs[side], hold = HOLD[side];
      const want = riding ? this.grasp(hold) : person.fit(ARMS[mode]);
      (riding ? hold.leg : LEGS[mode]).forEach((to, i) => { legs[i] = damp(legs[i], to, 6, dt); });
      const [thigh, shin, foot, out] = legs;
      person.leg(side, thigh + (mode === "fly" ? way * 0.2 : 0) + sway, shin, foot, out);
      for (const key of ["at", "elbow", "fingers", "palm"] as const) have[key].lerp(want[key], t);
      person.reach(side, { ...have, at: this.to.copy(have.at).add(this.shake.set(sway, sway * 0.5, riding ? 0 : Math.sin(time * 1.1 + way * 2) * 0.03)) });
    }
    person.body.position.y = mode === "stand" ? -person.sink(this.legs.L[0], this.legs.L[1]) : 0;
  }
  private grasp({ hand, elbow, fingers, palm }: (typeof HOLD)["L"]): Reach {
    return { at: v(hand[0], hand[1], hand[2]), elbow: v(elbow[0], elbow[1], elbow[2]), fingers: v(fingers[0], fingers[1], fingers[2]), palm: v(palm[0], palm[1], palm[2]) };
  }
  private sweep = 0;
  private back = new Quaternion();
  private to = v(0, 0, 0);
  private shake = v(0, 0, 0);
}
