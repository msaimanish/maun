import { Bone, Euler, Group, MathUtils, Matrix4, Mesh, Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3, type BufferGeometry, type Material } from "three";
import type { Move, People, Shape } from "./people";
import { v } from "./shape";
import type { Side } from "./steps";

export const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
export const turn = (from: number, to: number, rate: number, dt: number) => {
  const gap = ((((to - from) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return from + gap * (1 - Math.exp(-rate * dt));
};

export type { Side };
/** Small things cast no shadow. Nobody would see it, and each one has to be drawn twice more. */
const plain = (thing: Object3D) => thing.traverse(o => { o.castShadow = false; });
const NONE = new Quaternion(), ACROSS = v(1, 0, 0);
/** Where a hand goes. x is outwards, y up and z forwards from the shoulder, where 1 is a whole arm's length. */
export type Reach = { at: Vector3; /** The way the elbow points. */ elbow: Vector3; fingers: Vector3; /** The way the palm faces. */ palm: Vector3; /** If set, how far from the middle of the body the wrist is, in metres. */ middle?: number };

const third = v(0, 0, 0);
/** Three directions at right angles, starting from the fingers. */
function frame(m: Matrix4, fingers: Vector3, palm: Vector3) {
  fingers.normalize();
  palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
  m.makeBasis(fingers, palm, third.crossVectors(fingers, palm));
}

/**
 * A body with bones. Arms are moved by saying where the hand should be, and the elbow follows.
 * The head is separate, because in this story heads come off.
 */
export class Person {
  /** Everything below the neck. Its origin is on the ground, between the feet. */
  readonly body = new Group();
  readonly head = new Group();
  /** Where the head sits. */
  readonly neck = new Object3D();
  readonly bones: Record<string, Bone> = {};
  private skeleton: Skeleton;
  private rest: Record<string, Vector3> = {};
  private faces: Mesh[] = [];
  private grips: SkinnedMesh[] = [];

  constructor(readonly people: People, readonly shape: Shape) {
    const { joints } = people.person(shape), list = people.names.map(name => {
      const bone = new Bone();
      bone.name = name;
      this.bones[name] = bone;
      this.rest[name] = v(...joints[name]);
      return bone;
    });
    people.names.forEach((name, i) => {
      const parent = people.parents[i];
      this.bones[name].position.copy(this.rest[name]);
      if (parent) {
        this.bones[name].position.sub(this.rest[parent]);
        this.bones[parent].add(this.bones[name]);
      } else {
        this.body.add(this.bones[name]);
      }
    });
    this.body.updateMatrixWorld(true);
    this.skeleton = new Skeleton(list);
    this.bones.neck.add(this.neck);
  }

  joint(name: string): Vector3 {
    return this.rest[name];
  }

  /** Adds something that bends with the bones. */
  wear(geometry: BufferGeometry, material: Material, skeleton = this.skeleton): SkinnedMesh {
    const m = new SkinnedMesh(geometry, material);
    m.bind(skeleton, this.body.matrixWorld);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    this.body.add(m);
    if (geometry.morphAttributes.position) this.grips.push(m);
    return m;
  }

  /** Adds part of the face or hair. Its points are measured from the ground, like the body's. */
  crown(thing: Object3D, moves = false, shadow = false): void {
    if (thing instanceof Mesh) {
      thing.castShadow = thing.receiveShadow = true;
      if (moves) this.faces.push(thing);
    }
    if (!shadow) plain(thing);
    thing.position.sub(this.rest.neck);
    this.head.add(thing);
  }

  face(move: Move, amount: number) {
    for (const m of this.faces) {
      const i = m.morphTargetDictionary?.[move];
      if (i !== undefined) m.morphTargetInfluences![i] = amount;
    }
  }

  grip(side: Side, amount: number) {
    for (const m of this.grips) m.morphTargetInfluences![m.morphTargetDictionary![`grip${side}`]] = amount;
  }

  private to = v(0, 0, 0);
  private elbow = v(0, 0, 0);
  private a = v(0, 0, 0);
  private b = v(0, 0, 0);
  private q = new Quaternion();
  private p = new Quaternion();
  private from = new Matrix4();
  private onto = new Matrix4();

  /** Puts a hand somewhere, turned the way it should be. The elbow works itself out. */
  reach(side: Side, { at, elbow: bend, fingers, palm }: Reach, bones = this.bones) {
    const s = side === "L" ? 1 : -1, shoulder = this.rest[`upper${side}`], elbow = this.rest[`lower${side}`], hold = this.rest[`hand${side}`];
    const long = shoulder.distanceTo(elbow), low = elbow.distanceTo(hold), all = long + low;
    this.to.set(at.x * s, at.y, at.z).multiplyScalar(all);
    const far = MathUtils.clamp(this.to.length(), Math.abs(long - low) + 0.02, all * 0.997);
    this.to.setLength(far);
    // The elbow lies on a circle round the line from shoulder to hand. `bend` picks the spot.
    const along = (far * far + long * long - low * low) / (2 * far), out = Math.sqrt(Math.max(0, long * long - along * along));
    this.a.copy(this.to).normalize();
    this.b.set(bend.x * s, bend.y, bend.z);
    this.b.addScaledVector(this.a, -this.b.dot(this.a)).normalize();
    this.elbow.copy(this.a).multiplyScalar(along).addScaledVector(this.b, out);

    const upper = bones[`upper${side}`], lower = bones[`lower${side}`], hand = bones[`hand${side}`];
    this.a.copy(elbow).sub(shoulder).normalize();
    upper.quaternion.setFromUnitVectors(this.a, this.b.copy(this.elbow).normalize());
    this.a.copy(hold).sub(elbow).normalize();
    this.b.copy(this.to).sub(this.elbow).normalize().applyQuaternion(this.q.copy(upper.quaternion).invert());
    lower.quaternion.setFromUnitVectors(this.a, this.b);

    // The whole turn the hand needs, seen from the forearm.
    const [px, py, pz] = this.people.palm, [fx, fy, fz] = this.people.fingers;
    frame(this.from, this.b.set(fx * s, fy, fz), this.a.set(px * s, py, pz));
    frame(this.onto, this.b.set(fingers.x * s, fingers.y, fingers.z), this.a.set(palm.x * s, palm.y, palm.z));
    this.q.setFromRotationMatrix(this.onto.multiply(this.from.transpose()));
    this.p.copy(upper.quaternion).multiply(lower.quaternion).invert();
    this.q.premultiply(this.p);
    // Most of a twist happens in the forearm, as it does in real arms.
    this.a.copy(hold).sub(elbow).normalize();
    const twist = this.a.x * this.q.x + this.a.y * this.q.y + this.a.z * this.q.z;
    const half = this.p.set(this.a.x * twist, this.a.y * twist, this.a.z * twist, this.q.w).normalize();
    half.slerp(NONE, 0.45);
    lower.quaternion.multiply(half);
    hand.quaternion.copy(half).invert().multiply(this.q);
  }

  /** The same reach on this body, whose shoulders may be wider or narrower. */
  fit(reach: Reach): Reach {
    const { x } = this.rest.upperL, long = this.rest.upperL.distanceTo(this.rest.lowerL) + this.rest.lowerL.distanceTo(this.rest.handL), at = reach.at.clone();
    if (reach.middle !== undefined) at.x = (reach.middle - x) / long;
    return { ...reach, at };
  }

  /** Turns the legs, in radians. Positive bends each joint backwards. */
  leg(side: Side, thigh: number, shin: number, foot: number, out = 0) {
    this.bones[`thigh${side}`].rotation.set(thigh, 0, side === "L" ? out : -out);
    this.bones[`shin${side}`].rotation.x = shin;
    this.bones[`foot${side}`].rotation.x = foot;
  }

  /**
   * Puts an ankle somewhere, measured in the body's own metres, and turns the foot. The knee works itself out, bending
   * towards `knee`. If the leg is too short it points at the place instead.
   */
  plant(side: Side, ankle: Vector3, foot: Quaternion, knee: Vector3) {
    const hip = this.rest[`thigh${side}`], mid = this.rest[`shin${side}`], end = this.rest[`foot${side}`], { a, b } = this;
    const long = hip.distanceTo(mid), low = mid.distanceTo(end);
    this.to.copy(ankle).sub(hip);
    // A leg gets straight little by little. Otherwise the knee would snap back at the last moment.
    const all = long + low, soft = all * 0.982, room = all * 0.9995 - soft, wish = this.to.length(), far = Math.max(Math.abs(long - low) + 0.02, wish < soft ? wish : soft + room * (1 - Math.exp((soft - wish) / room)));
    this.to.setLength(far);
    const along = (far * far + long * long - low * low) / (2 * far), out = Math.sqrt(Math.max(0, long * long - along * along));
    a.copy(this.to).divideScalar(far);
    this.pole.copy(knee).addScaledVector(a, -knee.dot(a)).normalize();
    this.elbow.copy(a).multiplyScalar(along).addScaledVector(this.pole, out);

    const thigh = this.bones[`thigh${side}`], shin = this.bones[`shin${side}`];
    // Each bone turns so that its front keeps facing the way the knee bends.
    frame(this.from, a.copy(mid).sub(hip), b.set(0, 0, 1));
    frame(this.onto, a.copy(this.elbow), b.copy(this.pole));
    thigh.quaternion.setFromRotationMatrix(this.onto.multiply(this.from.transpose()));
    this.q.copy(thigh.quaternion).invert();
    frame(this.from, a.copy(end).sub(mid), b.set(0, 0, 1));
    frame(this.onto, a.copy(this.to).sub(this.elbow).applyQuaternion(this.q), b.copy(this.pole).applyQuaternion(this.q));
    shin.quaternion.setFromRotationMatrix(this.onto.multiply(this.from.transpose()));
    this.bones[`foot${side}`].quaternion.copy(shin.quaternion).invert().multiply(this.q).multiply(foot);
  }
  private pole = v(0, 0, 0);

  /** Where a leg turned like this puts the knee and ankle, in the body's own metres, and how the foot lies. */
  legAt(side: Side, thigh: number, shin: number, foot: number, out: number) {
    const way = side === "L" ? out : -out, upper = new Quaternion().setFromEuler(new Euler(thigh, 0, way)), lower = upper.clone().multiply(new Quaternion().setFromAxisAngle(ACROSS, shin));
    const hip = this.rest[`thigh${side}`], mid = this.rest[`shin${side}`], end = this.rest[`foot${side}`];
    const knee = mid.clone().sub(hip).applyQuaternion(upper).add(hip);
    return { knee, ankle: end.clone().sub(mid).applyQuaternion(lower).add(knee), foot: lower.multiply(new Quaternion().setFromAxisAngle(ACROSS, foot)) };
  }

  /** How far the hips sink when the legs bend like this, so the feet or knees stay on the ground. */
  sink(thigh: number, shin: number): number {
    const hip = this.rest.thighL, knee = this.rest.shinL, ankle = this.rest.footL, long = hip.y - knee.y, low = knee.y - ankle.y;
    return hip.y - Math.max(long * Math.cos(thigh) + 0.055, long * Math.cos(thigh) + low * Math.cos(thigh + shin) + ankle.y * Math.max(0, Math.cos(thigh + shin)));
  }

  /** Fixes something to a bone. It is placed in the same metres as the body. */
  attach(bone: string, thing: Object3D) {
    plain(thing);
    thing.position.sub(this.rest[bone]);
    this.bones[bone].add(thing);
  }

  /** The middle of the palm: things held here point along z, the way the thumb does. */
  palm(side: Side): Group {
    const s = side === "L" ? 1 : -1, [px, py, pz] = this.people.palm, [fx, fy, fz] = this.people.fingers, g = new Group();
    const fingers = v(fx * s, fy, fz), palm = v(px * s, py, pz), thumb = v(0, 0, 0).crossVectors(palm, fingers).multiplyScalar(-s).normalize();
    g.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(v(0, 0, 0).crossVectors(fingers, thumb), fingers, thumb));
    g.position.copy(this.rest[`hand${side}`]).addScaledVector(fingers, 0.085).addScaledVector(palm, 0.028);
    this.attach(`hand${side}`, g);
    return g;
  }

  /** A second skeleton that shares this body's spine, for the goddess's extra arms. */
  spare(names: string[]): { bones: Record<string, Bone>; skeleton: Skeleton } {
    const bones = { ...this.bones };
    for (const name of names) {
      const parent = this.people.parents[this.people.names.indexOf(name)]!, bone = new Bone();
      bone.position.copy(this.rest[name]).sub(this.rest[parent]);
      bones[parent].add(bone);
      bones[name] = bone;
    }
    this.body.updateMatrixWorld(true);
    const all = this.people.names.map(name => bones[name]);
    return { bones, skeleton: new Skeleton(all, this.skeleton.boneInverses.map(m => m.clone())) };
  }
}
