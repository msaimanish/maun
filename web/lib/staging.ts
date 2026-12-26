// Who stands where, line by line. No 3D code here, so the staging can be tested on its own.
// x runs left to right and z runs towards the player. Angles are in degrees, and 0 faces the player.

export type Doll =
  | "king" | "suraj" | "chandan" | "meera" | "goddess" | "bandit1" | "bandit2" | "bandit3"
  | "maya" | "suitor1" | "suitor2" | "suitor3" | "father" | "son" | "mother" | "daughter" | "child1" | "child2"
  | "tara" | "husband" | "friend" | "yogi";
export type Pose = "stand" | "weep" | "pray" | "raise" | "bow" | "fallen" | "strike" | "point" | "offer" | "kneel";
export type Held = "pot" | "bones" | "book";
export type Prop = "temple" | "river" | "ashes" | "snake" | "prints" | "eyes";
export type Spot = { at: [x: number, z: number]; face?: number; pose?: Pose; holds?: Held; walks?: boolean };
export type HeadSpot = { on: Doll } | { ground: [x: number, z: number] };
export type Betaal =
  | { mode: "ride" } | { mode: "hang" }
  | { mode: "fly" | "stand"; at: [x: number, y: number, z: number]; face?: number };
/**
 * wide and tall are how much must fit on screen, so the same shot works on a phone.
 * "king" keeps up with the King. "face" looks at Betaal, from in front of the King.
 */
export type Shot = { look: [x: number, y: number, z: number]; from?: number; up?: number; wide: number; tall: number; follow?: "king" | "face" };
export type Place = "tree" | "path" | "clearing";

export type Tableau = {
  place: Place;
  cast: Partial<Record<Doll, Spot>>;
  heads: Partial<Record<Doll, HeadSpot>>;
  props: Partial<Record<Prop, [x: number, z: number]>>;
  betaal: Betaal;
  shot: Shot;
  /** 1 is full torchlight. */
  light: number;
  /** 0 is night, 1 is morning. */
  dawn: number;
  /** Goes up each time magic bursts in the middle. */
  bursts: number;
};
type Without<T> = { [K in keyof T]?: T[K] | null };
type Change = {
  /** Seconds into the line. */
  t?: number;
  cast?: Without<Tableau["cast"]>;
  heads?: Without<Tableau["heads"]>;
  props?: Without<Tableau["props"]>;
  burst?: true;
} & Partial<Pick<Tableau, "place" | "betaal" | "shot" | "light" | "dawn">>;

export const TREE: [number, number] = [40, -2];
const RIDE: Betaal = { mode: "ride" };
const KING: Spot = { at: [-3.5, 3.1], face: 122 };
const WALKING: Spot = { at: [34, 1], face: -90, walks: true };
const STAGE: Shot = { look: [0, 1.05, 0], up: 7, wide: 3.1, tall: 3.4 };
/** From one side, so that whoever stands at the back can be seen. */
const ANGLED = 24;
const CLOSER: Shot = { look: [0, 1.05, 0], up: 5, wide: 2.3, tall: 2.6 };
/** He leans over the King's shoulder, straight at the player. */
const FACE: Shot = { look: [0, -0.06, 0], from: 16, up: 2, wide: 0.75, tall: 1.25, follow: "face" };
const OTHER_EAR: Shot = { ...FACE, from: 40 };
const TRACKING: Shot = { look: [0, 1.25, 0], from: -48, up: 5, wide: 1.9, tall: 2.7, follow: "king" };

const START: Tableau = {
  place: "clearing", cast: { king: KING }, heads: {}, props: {}, betaal: RIDE, shot: STAGE, light: 1, dawn: 0, bursts: 0,
};

const suitors = (z: number, pose: Pose): Partial<Record<Doll, Spot>> => ({
  suitor1: { at: [-1.7, z], pose }, suitor2: { at: [0, z], pose }, suitor3: { at: [1.7, z], pose },
});

/** The King has found him, face to upside-down face. */
const MEETING: Spot = { at: [TREE[0] + 0.62, -0.3], face: 88 };
/** The title screen: he hangs in his tree, against the moon. */
export const OPENING: Tableau = {
  ...START, place: "tree", cast: { king: MEETING }, betaal: { mode: "hang" },
  shot: { look: [TREE[0] + 1.35, 1.82, -0.3], from: 4, up: -4, wide: 1.55, tall: 2.05 },
};

/** The home screen: only him, in the same tree. The camera and the rest are in components/world/home.ts. */
export const HOME: Tableau = { ...OPENING, cast: {} };

/** Lines that follow on from each other. A line starts where the one before it ended. */
export const CHAINS: string[][] = [
  ["i1", "i2", "i3", "i4", "i5"],
  ["h1", "h2", "h3", "h4", "h5", "h6", "h7", "h8", "h9", "h10"],
  ["k1", "k2", "w1", "w2"],
  ["s1", "s2", "s3", "grief", "s4", "s5", "s6", "s7", "s8", "s9"],
  ["k3", "k4", "p1", "b1", "b2"],
  ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "v1", "v2", "v3"],
  ["x2"],
  ["z1"], ["z2"],
  ["n1", "n2", "n3"],
  ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "c11"],
  ["m1"],
  ["y1", "y2", "y3", "y4", "y5", "y6"],
];

const SCRIPT: Record<string, Change[]> = {
  // He is taken down from his tree.
  i1: [{ place: "tree", cast: { king: MEETING }, betaal: { mode: "hang" }, shot: { look: [TREE[0] + 1.45, 1.72, -0.35], from: 8, up: -3, wide: 0.8, tall: 1.15 } }],
  i2: [
    { cast: { king: { at: [TREE[0] + 1.6, 0.5], face: 180 } }, shot: { look: [TREE[0] + 1.2, 1.9, 0], from: 24, up: 0, wide: 1.9, tall: 3.8 } },
    { t: 2.2, betaal: RIDE },
    { t: 3, cast: { king: { at: [TREE[0] + 1.6, 0.9], face: -20 } } },
  ],
  i3: [{ place: "path", cast: { king: WALKING }, shot: TRACKING }],
  i4: [{ shot: FACE }, { t: 3.6, shot: { ...TRACKING, from: -34, wide: 2.6, tall: 3.4 } }],
  i5: [{ shot: OTHER_EAR }],

  // Two heads change places.
  h1: [
    { cast: { suraj: { at: [-1.1, 0.2], face: 10 } } },
    { t: 3.2, cast: { chandan: { at: [1.1, 0.2], face: -10, pose: "raise" } } },
    { t: 5, cast: { chandan: { at: [1.1, 0.2], face: -10 } } },
  ],
  h2: [
    { cast: { meera: { at: [-0.35, 0.6], face: -30 }, suraj: { at: [-1.05, 0.5], face: 35 }, chandan: { at: [1.5, 0], face: -30, pose: "pray" } }, shot: CLOSER },
    {
      t: 2.4, props: { temple: [0, -4.6] }, shot: STAGE,
      cast: { suraj: { at: [-1.1, -0.6], face: 170 }, meera: { at: [0, -0.3], face: 180 }, chandan: { at: [1.1, -0.6], face: 190 } },
    },
  ],
  h3: [{ props: { eyes: [-8.4, 4.4] }, shot: { look: [-3.9, 1.7, 3.3], from: 98, up: 3, wide: 1.6, tall: 2.5 } }],
  h4: [
    {
      props: { eyes: null }, shot: STAGE,
      cast: {
        suraj: { at: [-1.1, 0.2], face: -60 }, chandan: { at: [1.1, 0.2], face: 60 }, meera: { at: [0, 1.1], face: 0, pose: "weep" },
        bandit1: { at: [-2.1, 0.3], face: 90, pose: "raise" }, bandit2: { at: [2.1, 0.3], face: -90, pose: "raise" }, bandit3: { at: [0.1, -1], pose: "raise" },
      },
    },
    { t: 2.3, cast: { bandit1: { at: [-1.75, 0.3], face: 90, pose: "strike" }, bandit2: { at: [1.75, 0.3], face: -90, pose: "strike" } } },
    { t: 2.6, light: 0.45, heads: { suraj: { ground: [-0.55, 1.1] }, chandan: { ground: [0.65, 1.25] } } },
    { t: 2.85, cast: { suraj: { at: [-1.1, 0], face: 0, pose: "fallen" } } },
    { t: 3, cast: { chandan: { at: [1.1, 0], face: 0, pose: "fallen" } } },
    { t: 3.5, cast: { bandit1: null, bandit2: null, bandit3: null } },
  ],
  h5: [
    { light: 0.7, cast: { meera: { at: [0, 0.75], pose: "weep" } }, shot: CLOSER },
    { t: 2.6, burst: true, cast: { goddess: { at: [0, -1.5], pose: "raise" } }, light: 1, shot: { ...STAGE, from: 24, look: [0, 1.4, 0], tall: 3.8 } },
  ],
  h6: [
    { cast: { goddess: { at: [0, -1.5], pose: "offer" }, meera: { at: [0, 0.6], face: 180, pose: "pray" } } },
    { t: 2.2, shot: { ...CLOSER, from: 30, look: [0, 1.4, -0.6], tall: 3.2 } },
  ],
  h7: [
    { light: 0.35, cast: { goddess: null, meera: { at: [0, 0.7], face: 0, pose: "offer" } }, shot: CLOSER },
    { t: 1.5, heads: { suraj: { on: "chandan" }, chandan: { on: "suraj" } } },
  ],
  h8: [{ light: 0.8, shot: FACE }],
  h9: [
    { light: 1, burst: true, shot: CLOSER, cast: { meera: { at: [0, -0.7], pose: "pray" }, chandan: { at: [0.8, 0.8], face: -10 }, suraj: { at: [-1.4, 0], pose: "stand" } } },
    { t: 3.7, cast: { chandan: { at: [1.4, 0], face: -10 }, suraj: { at: [-0.8, 0.8], face: 10 } } },
  ],
  h10: [{ shot: STAGE, cast: { suraj: { at: [-1.3, 0.3], face: 25, pose: "offer" }, chandan: { at: [1.3, 0.3], face: -25, pose: "offer" }, meera: { at: [0, 0], face: 0 } } }],

  // He escapes, and comes back with a word. Nothing here hints at which word it is.
  k1: [
    { place: "path", cast: { king: { at: [24, 1], face: -60 } }, shot: { ...TRACKING, wide: 2.4, tall: 3.6, look: [0, 1.8, 0] } },
    { t: 0.8, betaal: { mode: "fly", at: [28, 3.9, -2.8] } },
  ],
  k2: [
    { place: "tree", cast: { king: { at: [TREE[0] + 1.6, 1.1], face: 180 } }, betaal: { mode: "hang" }, shot: { look: [TREE[0] + 1.3, 1.9, 0], from: 12, up: 0, wide: 1.6, tall: 3.6 } },
  ],
  w1: [{ place: "path", cast: { king: WALKING }, betaal: RIDE, shot: FACE }],
  w2: [{ shot: OTHER_EAR }],

  // Three men who look exactly alike.
  s1: [
    { shot: { ...STAGE, from: ANGLED }, cast: { maya: { at: [0, 0.9] }, ...suitors(-0.7, "offer") } },
    { t: 2.4, props: { snake: [0.35, 1.25] }, shot: { ...CLOSER, from: ANGLED } },
    { t: 4.6, cast: { maya: { at: [0, 0.9], pose: "fallen" } }, light: 0.7 },
  ],
  s2: [{ props: { snake: null }, shot: STAGE, cast: suitors(-0.5, "weep") }],
  s3: [{ light: 0.85, shot: OTHER_EAR }],
  grief: [{ light: 1, cast: { maya: null, ...suitors(0, "weep") }, shot: { look: [0, 1.1, 0], up: 3, wide: 2.55, tall: 3 } }],
  s4: [
    { cast: { suitor1: { at: [-0.9, 0.5], face: 60, pose: "kneel" }, suitor2: null, suitor3: null }, props: { ashes: [0.1, 0.2] }, shot: CLOSER },
  ],
  s5: [
    { cast: { suitor1: { at: [-1.7, 0.1], face: 60, pose: "kneel" }, suitor2: { at: [1.1, 0.7], face: 100, holds: "bones", pose: "offer" } }, props: { ashes: [-0.8, 0], river: [2.3, 0.4] }, shot: { ...STAGE, look: [0.6, 0.9, 0] } },
  ],
  s6: [{ props: { snake: [-3.1, 3.8] }, shot: { look: [-3.3, 0.55, 3.5], from: 20, up: 12, wide: 1.2, tall: 1.6 } }],
  s7: [
    {
      props: { snake: null, river: null, ashes: [0, 0.2] }, shot: STAGE,
      cast: { suitor1: { at: [-1.5, 0.1], face: 60, pose: "kneel" }, suitor2: { at: [1.6, -0.2], face: -40 }, suitor3: { at: [0, -1.1], holds: "book" } },
    },
  ],
  s8: [
    { cast: { suitor3: { at: [0, -1.1], holds: "book", pose: "raise" } }, light: 0.6, shot: { ...CLOSER, from: ANGLED } },
    { t: 1.5, burst: true, light: 1, props: { ashes: null }, cast: { maya: { at: [0, 0.4] } } },
  ],
  s9: [
    { shot: { ...STAGE, from: ANGLED }, cast: { maya: { at: [0, 0.7] }, suitor1: { at: [-1.7, -0.2], face: 20, pose: "offer" }, suitor2: { at: [1.7, -0.2], face: -20, pose: "offer" }, suitor3: { at: [0, -1.1], holds: "book", pose: "offer" } } },
  ],

  // He uses the player's own words.
  k3: [
    { place: "path", cast: { king: WALKING }, shot: { ...TRACKING, wide: 2.8, tall: 4.2, look: [0, 1.9, 0] } },
    { t: 0.1, betaal: { mode: "fly", at: [32.6, 3, -1.2] } },
  ],
  k4: [{ betaal: RIDE, shot: TRACKING }],
  p1: [{ shot: FACE, light: 0.75 }],
  b1: [{ shot: { ...FACE, from: 4, wide: 0.62, tall: 1.05 } }],
  b2: [{ shot: { ...FACE, from: 30, wide: 0.62, tall: 1.05 } }],

  // Two pairs of footprints.
  f1: [{ cast: { father: { at: [-0.8, 0.3], face: 60 }, son: { at: [-1.7, 0.5], face: 60 } } }],
  f2: [
    { props: { prints: [0.9, 0.7] }, cast: { father: { at: [-0.7, 0.2], face: 50, pose: "bow" }, son: { at: [-1.6, 0.5], face: 60, pose: "bow" } } },
    { t: 1.6, shot: { look: [0.7, 0.3, 0.5], up: 24, wide: 1.9, tall: 1.9 } },
  ],
  f3: [{ shot: CLOSER, cast: { father: { at: [-0.7, 0.2], face: 40, pose: "point" }, son: { at: [-1.6, 0.4], face: 60 } } }],
  f4: [
    { shot: STAGE, cast: { father: { at: [-1.1, 0.2], face: 60 }, son: { at: [-2, 0.65], face: 60 }, daughter: { at: [0.8, 0.3], face: -30 } } },
    { t: 3.6, cast: { mother: { at: [1.8, 0.5], face: -40 } } },
  ],
  f5: [
    { props: { prints: null } },
    {
      t: 1.6, cast: {
        father: { at: [-1.75, 0.3], face: 35, pose: "pray" }, daughter: { at: [-0.95, 0.3], face: -35, pose: "pray" },
        son: { at: [0.95, 0.3], face: 35, pose: "pray" }, mother: { at: [1.75, 0.3], face: -35, pose: "pray" },
      },
    },
  ],
  f6: [
    { cast: { father: { at: [-1.75, 0.1], face: 15 }, daughter: { at: [-0.95, 0.1], face: 0 }, son: { at: [0.95, 0.1] }, mother: { at: [1.75, 0.1], face: -15 } } },
    { t: 0.4, cast: { child1: { at: [-1.3, 0.9] }, child2: { at: [1.3, 0.9] } } },
  ],
  f7: [{ shot: CLOSER, cast: { child1: { at: [-0.45, 1.1], face: 40 }, child2: { at: [0.45, 1.1], face: -40 } } }],
  f8: [{ shot: { ...FACE, wide: 0.62, tall: 1.05 } }],
  f9: [{ shot: { ...OTHER_EAR, wide: 0.55, tall: 0.95 } }],

  // Morning comes.
  v1: [{ light: 0.8, shot: { ...FACE, wide: 1, tall: 1.6 } }],
  v2: [
    {
      dawn: 0.45, shot: CLOSER, betaal: { mode: "stand", at: [-0.6, 0, 0.5], face: 40 },
      cast: {
        king: { at: [0.7, 0.8], face: -55 }, father: null, son: null, mother: null, daughter: null, child1: null, child2: null,
      },
    },
  ],
  v3: [{ dawn: 1, betaal: RIDE, cast: { king: { at: [0, 0.4], face: 150 } }, shot: { look: [0, 1.7, 0], up: 3, wide: 2.6, tall: 4.2 } }],

  x2: [
    { place: "tree", cast: { king: { at: [TREE[0] - 0.6, 1.6], face: 160 } }, betaal: { mode: "fly", at: [TREE[0] + 1.2, 4.4, 0] }, shot: { look: [TREE[0] + 0.8, 2.3, 0], from: 8, up: -2, wide: 2.4, tall: 4.6 } },
    { t: 2.4, betaal: { mode: "hang" } },
  ],
};

// Quick Play tells each tale in one line.
SCRIPT.z1 = [
  { cast: { suraj: { at: [-1.3, 0.3], face: 25 }, chandan: { at: [1.3, 0.3], face: -25 }, meera: { at: [0, 0], face: 0 } } },
  { t: 1.1, burst: true, heads: { suraj: { on: "chandan" }, chandan: { on: "suraj" } } },
  { t: 3, cast: { suraj: { at: [-1.3, 0.3], face: 25, pose: "offer" }, chandan: { at: [1.3, 0.3], face: -25, pose: "offer" } } },
];
SCRIPT.z2 = [
  { light: 0.7, shot: { ...STAGE, from: ANGLED }, cast: { maya: { at: [0, 0.7], pose: "fallen" }, ...suitors(-0.5, "weep") } },
  { t: 1.6, light: 1, shot: STAGE, props: { ashes: [0, 0.2] }, cast: { maya: null, suitor1: { at: [-1.5, 0.1], face: 60, pose: "kneel" }, suitor2: null, suitor3: null } },
  { t: 3.2, cast: { suitor2: { at: [1.6, 0.1], face: 60, holds: "bones", pose: "offer" } } },
  { t: 4.6, cast: { suitor3: { at: [0, -1.1], holds: "book", pose: "raise" } } },
  { t: 5.4, burst: true, props: { ashes: null }, shot: { ...STAGE, from: ANGLED }, cast: { maya: { at: [0, 0.7] } } },
  { t: 7, cast: { suitor1: { at: [-1.7, -0.2], face: 20, pose: "offer" }, suitor2: { at: [1.7, -0.2], face: -20, pose: "offer" }, suitor3: { at: [0, -1.1], holds: "book", pose: "offer" } } },
];

// The second night. He was lying about not flying away.
Object.assign(SCRIPT, {
  n1: [
    { place: "tree", dawn: 0.15, cast: { king: { at: [TREE[0] - 0.6, 1.6], face: 160 } }, betaal: { mode: "fly", at: [TREE[0] + 1.2, 4.4, 0] }, shot: { look: [TREE[0] + 0.8, 2.3, 0], from: 8, up: -2, wide: 2.4, tall: 4.6 } },
    { t: 2, dawn: 0, betaal: { mode: "hang" } },
  ],
  n2: [{ place: "path", dawn: 0, cast: { king: WALKING }, betaal: RIDE, shot: TRACKING }],
  n3: [{ shot: OTHER_EAR }],

  // A promise, and three people who each let something go.
  c1: [
    { shot: CLOSER, cast: { child1: { at: [-0.45, 0.6], face: 50, pose: "offer" }, child2: { at: [0.45, 0.6], face: -50 } } },
    { t: 4, shot: STAGE, cast: { child1: null, child2: null, tara: { at: [-0.8, 0.3], face: 40 }, friend: { at: [0.8, 0.3], face: -40 } } },
  ],
  c2: [
    { props: { temple: [0, -4.6] }, cast: { friend: null, tara: { at: [-0.5, 0.4], face: 30 } } },
    { t: 0.6, cast: { husband: { at: [0.5, 0.4], face: -30 } } }, // once the friend has gone from there
    { t: 2.2, shot: CLOSER, cast: { tara: { at: [-0.5, 0.4], face: 55, pose: "pray" } } },
  ],
  c3: [
    { cast: { husband: { at: [0.75, 0.4], face: 10, pose: "bow" } } },
    { t: 4, cast: { husband: { at: [0.75, 0.4], face: -30, pose: "point" } } },
  ],
  c4: [
    { light: 0.6, props: { temple: null }, shot: STAGE, cast: { husband: null, tara: { at: [-1.2, 0.3], face: 80 } } },
    { t: 1.5, cast: { tara: { at: [-0.4, 0.5], face: 70 } } },
    { t: 4.2, shot: CLOSER, cast: { bandit1: { at: [0.8, 0.3], face: -70, pose: "raise" }, tara: { at: [-0.55, 0.5], face: 70, pose: "raise" } } },
  ],
  c5: [{ props: { eyes: [-8.4, 4.4] }, shot: { look: [-3.9, 1.7, 3.3], from: 98, up: 3, wide: 1.6, tall: 2.5 } }],
  c6: [{ props: { eyes: null }, light: 0.75, shot: CLOSER, cast: { tara: { at: [-0.55, 0.5], face: 55, pose: "offer" }, bandit1: { at: [0.8, 0.3], face: -55 } } }],
  c7: [{ shot: STAGE, cast: { bandit1: { at: [1.1, 0.2], face: -40, pose: "bow" }, tara: { at: [-0.2, 0.7], face: 100 } } }],
  c8: [
    { light: 1, cast: { bandit1: null, tara: { at: [-0.5, 0.4], face: 50 }, friend: { at: [0.6, 0.4], face: -40, pose: "weep" } }, shot: CLOSER },
    { t: 3.4, cast: { friend: { at: [0.6, 0.4], face: -40, pose: "pray" } } },
    { t: 6, cast: { friend: { at: [0.6, 0.4], face: -30, pose: "point" } } },
  ],
  c9: [{ shot: FACE }],
  c10: [
    { light: 0.75, shot: STAGE, cast: { friend: null, tara: { at: [-0.8, 0.5], face: 60 }, bandit1: { at: [0.9, 0.3], face: -55 } } },
    { t: 3, shot: CLOSER, cast: { tara: { at: [-0.55, 0.5], face: 55, pose: "offer" }, bandit1: { at: [0.8, 0.3], face: -30, pose: "pray" } } },
  ],
  c11: [{
    light: 1, shot: { ...STAGE, from: ANGLED },
    cast: { tara: { at: [0, 0.7] }, husband: { at: [-1.7, -0.2], face: 20, pose: "offer" }, bandit1: { at: [0, -1.1], pose: "offer" }, friend: { at: [1.7, -0.2], face: -20, pose: "offer" } },
  }],

  // The same picture as every whispered word, so it hints at nothing.
  m1: [{ place: "path", cast: { king: WALKING }, shot: FACE }],

  // He tells the King who is waiting for him.
  y1: [{ place: "path", light: 0.8, cast: { king: WALKING }, shot: FACE }],
  y2: [
    { place: "clearing", props: { ashes: [1.5, -0.6] }, cast: { king: KING, yogi: { at: [0, 0], face: -10 } }, shot: STAGE },
    { t: 3.4, light: 0.55, shot: CLOSER, cast: { yogi: { at: [0, 0], face: -10, pose: "strike" } } },
  ],
  y3: [{ cast: { yogi: { at: [-2.4, 2.5], face: -20, pose: "raise" } }, shot: { look: [-2.6, 1.35, 2.6], from: 8, up: 0, wide: 1.3, tall: 1.7 } }],
  y4: [{ light: 0.9, cast: { yogi: null }, shot: OTHER_EAR }],
  y5: [
    { light: 1, dawn: 0.35, shot: STAGE, cast: { king: { at: [-1, 0.4], face: 70 }, yogi: { at: [0.5, 0.3], face: -60, pose: "bow" } } },
    { t: 2.6, cast: { king: { at: [-0.75, 0.4], face: 80, pose: "raise" } } },
    { t: 3.8, burst: true, cast: { king: { at: [-0.75, 0.4], face: 60 }, yogi: null } },
  ],
  y6: [{ dawn: 1, props: { ashes: null }, cast: { king: { at: [0.7, 0.8], face: -35 } }, betaal: { mode: "stand", at: [-0.6, 0, 0.5], face: 35 }, shot: CLOSER }],
} satisfies Record<string, Change[]>);

/** When he reacts, the tale stays as it was and the player sees his face. */
const REACTIONS: Record<string, Shot> = {
  r1: { ...FACE, wide: 0.6, tall: 1 }, r2: { ...FACE, from: 4, wide: 0.6, tall: 1 }, r3: { ...OTHER_EAR, wide: 0.6, tall: 1 },
  o1: FACE, a1: FACE, q1: OTHER_EAR, t1: FACE, t2: FACE, g1: OTHER_EAR, d1: FACE, d2: OTHER_EAR, x1: FACE,
};

/** The staging a line belongs to. Every whispered word looks the same, and so does every grieving man. */
export function cueOf(line: string): string {
  if (line.startsWith("word_") || line.startsWith("rhyme_")) return "w2";
  if (line.startsWith("grief_")) return "grief";
  return line;
}

export const isReaction = (line: string) => cueOf(line) in REACTIONS;
export const isStaged = (line: string) => cueOf(line) in SCRIPT || isReaction(line);

function apply(before: Tableau, { t: _, cast, heads, props, burst, ...rest }: Change): Tableau {
  const merge = <T extends object>(old: T, change?: Without<T>): T =>
    Object.fromEntries(Object.entries({ ...old, ...change }).filter(([, v]) => v !== null)) as T;
  return {
    ...before, ...rest,
    cast: merge(before.cast, cast), heads: merge(before.heads, heads), props: merge(before.props, props),
    bursts: before.bursts + (burst ? 1 : 0),
  };
}

/** Who a line is about, moment by moment. The others look there. Riddles and the grieving men have nobody, so nothing gives an answer away. */
const LEADS: Record<string, [from: number, who: Doll | null][]> = {
  h1: [[0, "suraj"], [3.2, "chandan"]], h2: [[0, "meera"], [2.4, null]], h4: [[0, "bandit3"], [3.3, "meera"]], h5: [[0, "meera"], [2.6, "goddess"]], h6: [[0, "goddess"]], h7: [[0, "meera"]], h9: [[0, "chandan"], [3.7, "suraj"]],
  s1: [[0, "maya"]], s4: [[0, "suitor1"]], s5: [[0, "suitor2"]], s7: [[0, "suitor3"]], s8: [[0, "suitor3"], [1.5, "maya"]],
  f1: [[0, "father"]], f3: [[0, "father"]], f4: [[0, "daughter"], [3.6, "mother"]],
  c1: [[0, "child1"], [4, "tara"]], c2: [[0, "tara"]], c3: [[0, "husband"]], c4: [[0, "tara"], [4.2, "bandit1"]], c6: [[0, "tara"]], c7: [[0, "bandit1"]], c8: [[0, "friend"]], c10: [[0, "bandit1"]],
  y2: [[0, "yogi"]], y3: [[0, "yogi"]], y5: [[0, "yogi"], [3.8, null]],
};
export function leadAt(line: string | null, seconds: number): Doll | null {
  let lead: Doll | null = null;
  for (const [from, who] of LEADS[line ?? ""] ?? []) if (from <= seconds) lead = who;
  return lead;
}

/** Everything on stage, some seconds into a line. Reactions happen in front of the line they interrupted. */
export function tableauAt(line: string | null, seconds: number, interrupted: string | null = null): Tableau {
  if (line === null) return OPENING;
  const cue = cueOf(line), react = cue in REACTIONS;
  // The world asks many times a second, and the answer only changes a few times in each line.
  let count = 0;
  for (const { t = 0 } of SCRIPT[cue] ?? []) if (t <= seconds) count++;
  const key = react ? `${cue} ${interrupted}` : cue, known = (KNOWN[key] ??= []);
  return (known[count] ??= react ? { ...tableauAt(interrupted, Infinity), betaal: RIDE, shot: REACTIONS[cue] } : build(cue, seconds));
}
const KNOWN: Record<string, Tableau[]> = {};

function build(cue: string, seconds: number): Tableau {
  const chain = CHAINS.find(c => c.includes(cue)) ?? [cue];
  let now = START;
  for (const id of chain) {
    const last = id === cue;
    for (const change of SCRIPT[id] ?? []) if (!last || (change.t ?? 0) <= seconds) now = apply(now, change);
    if (last) break;
  }
  return now;
}
