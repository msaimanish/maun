import { Vector3 } from "three";
import { expect, test } from "vitest";
import { strips } from "../components/world/strips";

test("splitting the forest into strips loses nothing and keeps each strip narrow", () => {
  const items = Array.from({ length: 500 }, (_, i) => ({ at: new Vector3(((i * 37) % 720) / 10 - 20, 0, i % 7) }));
  const cut = strips(items, 6);
  expect(cut.flat().sort()).toEqual(items.map((_, i) => i).sort());
  for (const strip of cut) {
    const xs = strip.map(i => items[i].at.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(6);
  }
});
