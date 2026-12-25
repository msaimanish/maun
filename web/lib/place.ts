// Where Betaal is, in metres from the player's head. They face down the z axis, so behind is above 0.
const PLACES: Record<string, [x: number, y: number, z: number]> = {
  front: [0, 0, -1],
  back: [0, 0, 1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  behindLeft: [-0.7, 0, 0.7],
  behindRight: [0.7, 0, 0.7],
  far: [0, 0.5, -4],
};

export function place(pos: string): [x: number, y: number, z: number] {
  const found = PLACES[pos];
  if (!found) throw new Error(`No place called ${pos}`);
  return found;
}
