// Where the light comes from. Every light belongs to a place and not to the camera, so a cut never moves a shadow.
// No 3D code here, so it can be tested on its own.
import { TREE, type Place } from "../../lib/staging";

type Point = [x: number, y: number, z: number];

/** Where the moon is in the sky of each place. */
export const MOONS: Record<Place, Point> = { tree: [-0.045, 0.045, -1], path: [0.1, 0.24, -1], clearing: [-0.24, 0.27, -1] };

/** The big fire beside the player, which lights the faces. On the path it is counted from the King. */
const FIRE: Record<Place, Point> = { tree: [TREE[0] + 5.2, 5, 5.4], path: [-4.4, 5, 5.2], clearing: [2.7, 5.2, 5.2] };
export function fireAt(place: Place, king: readonly number[]): Point {
  const [x, y, z] = FIRE[place];
  return place === "path" ? [king[0] + x, y, king[2] + z] : [x, y, z];
}

const FAR = 10.5, HIGH = 9;
/** The moon's light comes from its side of the sky, but from higher up, or every shadow would cross the whole clearing. */
export function moonlightAt([x, , z]: Point, over: readonly number[]): Point {
  const long = Math.hypot(x, z);
  return [over[0] + (x / long) * FAR, HIGH, over[2] + (z / long) * FAR];
}
