import { describe, expect, it } from "vitest";
import { doing, FILES, lit, shareOf } from "../lib/loading";

describe("the loading screen", () => {
  it("starts dark and is only full when every file and every person is ready", () => {
    expect(shareOf(0, 0)).toBe(0);
    expect(shareOf(FILES, 1)).toBe(1);
    expect(shareOf(FILES, 0.95)).toBeLessThan(1);
    expect(shareOf(FILES - 1, 0)).toBeLessThan(shareOf(FILES, 0));
  });

  it("lights one torch for each third, and the last only at the end", () => {
    expect([0, 0.2, 0.34, 0.6, 0.7, 0.99, 1].map(lit)).toEqual([0, 0, 1, 1, 2, 2, 3]);
  });

  it("says what it is doing, all the way to the end", () => {
    expect([0, 0.3, 0.7, 0.98].map(doing)).toEqual(["Loading the game", "Loading the game", "Building the forest", "Almost ready"]);
  });
});
