import { Group, LatheGeometry, MeshPhysicalMaterial, MeshStandardMaterial, SplineCurve, Vector2, type BufferGeometry, type Material, type Texture } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { dice, limb, mesh, points, v, type Path } from "./shape";

/** Old varnish, for painted wood and clay. */
export const lacquer = (colour: string, map?: Texture) =>
  new MeshPhysicalMaterial({ color: map ? "#ffffff" : colour, ...(map && { map }), roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.4 });
export const GOLD = new MeshStandardMaterial({ color: "#d9962f", roughness: 0.34, metalness: 1, emissive: "#1c0d00" });

export const tube = (path: Path, radius: number, material: Material, sides = 8) => mesh(limb(points(path), () => radius, { sides, rings: 16, tile: 0.2 }), material);

export function turned(profile: [r: number, y: number][]): LatheGeometry {
  const curve = new SplineCurve(profile.map(([r, y]) => new Vector2(r, y)));
  return new LatheGeometry(curve.getSpacedPoints(44), 40);
}

/** Many thin locks, joined into one shape. */
export function locks(paths: Path[], thick: number, strands: number, spread: number, seed = 1): BufferGeometry {
  const roll = dice(seed);
  return mergeGeometries(paths.flatMap(path => Array.from({ length: strands }, () => {
    const shift = v(roll() - 0.5, roll() * 0.4 - 0.2, roll() - 0.5).multiplyScalar(spread * 2);
    return limb(points(path).map((p, i) => p.addScaledVector(shift, 0.35 + i * 0.35)), t => thick * (1 - t * 0.85), { sides: 4, rings: 8, tile: 0.1 });
  })));
}

/** Several shapes that share a material, drawn in one go. */
export function joined(shapes: BufferGeometry[]): BufferGeometry {
  return mergeGeometries(shapes.map(g => {
    const plain = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(plain.attributes)) if (name !== "position" && name !== "normal" && name !== "uv") plain.deleteAttribute(name);
    return plain;
  }));
}
export const group = (...things: (Parameters<Group["add"]>[0] | null | false | undefined)[]) => {
  const g = new Group();
  for (const thing of things) if (thing) g.add(thing);
  return g;
};
