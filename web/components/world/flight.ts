import { Quaternion, Vector3 } from "three";
import { glide, smooth } from "./motion";
import { v } from "./shape";

/** A head on its way from one place to another. */
export type Flight = { from: Vector3; turn: Quaternion; /** Seconds since it left. */ gone: number; };

const UP = v(0, 1, 0), way = v(0, 0, 0), over = v(0, 0, 0), near = v(0, 0, 0), roll = new Quaternion();
/** Falling: it drops, bounces once and rolls to a stop. */
const DROP = 0.5, HOP = 0.24, ROLL = 0.75;
/** Rising: it stirs, lifts off, and comes down onto a neck. */
const STIR = 0.28, CROSS = 1.35;
export const FALLS = DROP + HOP + ROLL, RISES = STIR + CROSS;
const PULL = 9.8;

/** A head that has been knocked off. `at` and `turned` are filled in, and `to` and `lies` say how it ends up. */
export function tumble({ from, turn, gone }: Flight, to: Vector3, lies: Quaternion, at: Vector3, turned: Quaternion) {
  way.copy(to).sub(from).setY(0);
  const far = way.length() || 1, t = Math.min(gone, FALLS), lift = (to.y - from.y) / DROP + (PULL * DROP) / 2;
  way.divideScalar(far);
  // Most of the way through the air, a little on the bounce, and the rest rolling slower and slower.
  const air = Math.min(1, t / DROP), hop = Math.min(1, Math.max(0, (t - DROP) / HOP)), rest = 1 - (1 - Math.min(1, Math.max(0, (t - DROP - HOP) / ROLL))) ** 2.4;
  const along = air * 0.74 + hop * 0.12 + rest * 0.14;
  at.copy(from).addScaledVector(way, far * along);
  at.y = t < DROP ? from.y + lift * t - (PULL * t * t) / 2 : to.y + 4 * 0.075 * hop * (1 - hop);
  over.crossVectors(UP, way);
  turned.slerpQuaternions(turn, lies, smooth(0, 0.8, along)).premultiply(roll.setFromAxisAngle(over, Math.PI * 2 * (along - 1)));
}

/** A head carried onto a neck. It comes down along the neck, and not from the side. `bow` is how far it swings out on the way. */
export function carry({ from, turn, gone }: Flight, to: Vector3, faces: Quaternion, bow: number, at: Vector3, turned: Quaternion) {
  const stir = Math.min(1, Math.max(0, gone / STIR)), t = glide(Math.min(1, Math.max(0, (gone - STIR * 0.6) / (RISES - STIR * 0.6)))), s = 1 - t;
  near.copy(UP).applyQuaternion(faces).multiplyScalar(0.3).add(to);
  near.y += 0.3;
  way.copy(from);
  way.y += 1.25;
  way.z += bow;
  at.copy(from).multiplyScalar(s * s * s).addScaledVector(way, 3 * s * s * t).addScaledVector(near, 3 * s * t * t).addScaledVector(to, t * t * t);
  // It trembles before it leaves the ground.
  at.y += Math.sin(gone * 34) * 0.006 * stir * (1 - smooth(0, 0.12, t));
  turned.slerpQuaternions(turn, faces, smooth(0.05, 0.92, t)).premultiply(roll.setFromAxisAngle(UP, Math.sin(t * Math.PI) ** 2 * Math.sign(bow) * 0.9));
}
