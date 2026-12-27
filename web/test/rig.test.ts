import { expect, test } from "vitest";
import { fireAt, moonlightAt, MOONS } from "../components/world/rig";

const angle = (from: readonly number[], to: readonly number[]) => (Math.atan2(to[0] - from[0], to[2] - from[2]) * 180) / Math.PI;
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

test("the fire stays where it is, so the shadows keep their side when the camera cuts", () => {
  expect(fireAt("clearing", [0, 0, 0])).toEqual(fireAt("clearing", [-3.5, 0, 3.1]));
  expect(fireAt("tree", [40, 0, 0])).toEqual(fireAt("tree", [43, 0, 0]));
});

test("on the path the fire keeps up with the King", () => {
  const a = fireAt("path", [34, 0, 1]), b = fireAt("path", [20, 0, 1]);
  expect(a[0] - b[0]).toBeCloseTo(14);
  expect([a[1], a[2]]).toEqual([b[1], b[2]]);
});

test("the fire lights every face the camera looks at", () => {
  // Where each one stands, and which way they face: the dolls, the King at the edge, the King on the path, the King at the tree.
  const faces = [["clearing", [0, 0, 0], 0], ["clearing", [-3.5, 0, 3.1], 122], ["path", [34, 0, 1], -90], ["tree", [40.6, 0, -0.3], 88]] as const;
  for (const [place, at, face] of faces) expect(apart(angle(at, fireAt(place, at)), face)).toBeLessThan(75);
});

test("moonlight comes from where the moon is in the sky", () => {
  for (const place of ["tree", "path", "clearing"] as const) {
    const [x, , z] = MOONS[place], light = moonlightAt(MOONS[place], [5, 0, 5]);
    expect(apart(angle([5, 0, 5], light), angle([0, 0, 0], [x, 0, z]))).toBeLessThan(0.01);
    expect(light[1]).toBeGreaterThan(5); // higher than it looks, so that shadows stay short
  }
});

test("in the clearing the moon and the fire light opposite sides", () => {
  expect(Math.sign(MOONS.clearing[0])).toBe(-Math.sign(fireAt("clearing", [0, 0, 0])[0]));
});
