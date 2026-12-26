import type { Vector3 } from "three";

/** Which things stand in the same strip of the path, by their place in the list. A strip that nobody can see isn't drawn. */
export function strips(items: { at: Vector3 }[], wide: number): number[][] {
  const found = new Map<number, number[]>();
  items.forEach(({ at }, i) => {
    const key = Math.floor(at.x / wide);
    found.set(key, [...(found.get(key) ?? []), i]);
  });
  return [...found.values()];
}
