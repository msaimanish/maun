import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Euler, Quaternion, Ray, Vector3, type Texture } from "three";
import { describe, expect, it } from "vitest";
import { inside, KNEEL, sash, skirt, upended } from "../components/world/cloth";
import { LOOKS } from "../components/world/looks";
import { open, type Shape } from "../components/world/people";
import { Person } from "../components/world/person";

const at = join(__dirname, "../public/people"), bytes = readFileSync(join(at, "people.bin"));
const none = {} as Texture;
const people = open(JSON.parse(readFileSync(join(at, "people.json"), "utf8")), bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, { man: none, woman: none, old: none, body: none });
const SHAPES: Shape[] = ["man", "strong", "heavy", "elder", "gaunt", "woman", "crone", "child", "ghost"];

describe("the human models", () => {
  it("are the size of real people, standing on the ground", () => {
    for (const shape of SHAPES) {
      const { tall, eye } = people.person(shape), ys = people.at(shape).filter((_, i) => i % 3 === 1);
      expect(Math.min(...ys)).toBeCloseTo(0, 2);
      expect(tall).toBeGreaterThan(shape === "child" ? 1.2 : 1.5);
      expect(tall).toBeLessThan(1.85);
      expect(eye[1]).toBeLessThan(tall);
    }
  });

  it("have a closed mouth that opens downwards", () => {
    const [x, y, z] = people.person("man").marks.mouth, head = people.cut("man", people.index("head"), { face: true, moves: ["open"] });
    const p = head.attributes.position, move = head.morphAttributes.position![0];
    let lowest = 0;
    for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - x, p.getY(i) - y, p.getZ(i) - z) < 0.03) lowest = Math.min(lowest, move.getY(i));
    expect(lowest).toBeLessThan(-0.008);
  });

  it("give every point bones that add up to one", () => {
    for (const part of ["torso", "arms", "legs"] as const) {
      const wrong = [...new Set(people.index(part))].filter(i => people.bonesOf(i).reduce((sum, [, w]) => sum + w, 0) !== 255);
      expect(wrong).toEqual([]);
    }
  });
});

describe("finding the skin along a line", () => {
  /** The plain way: try every triangle. */
  function slow(shape: Shape, parts: ("head" | "torso" | "arms")[], from: Vector3, way: Vector3) {
    const p = people.at(shape), line = new Ray(from, way.clone().normalize()), a = new Vector3(), b = new Vector3(), c = new Vector3(), at = new Vector3();
    let far = -Infinity;
    for (const part of parts) for (let tri = people.index(part), i = 0; i < tri.length; i += 3) {
      a.fromArray(p, tri[i] * 3);
      b.fromArray(p, tri[i + 1] * 3);
      c.fromArray(p, tri[i + 2] * 3);
      if (line.intersectTriangle(a, b, c, false, at)) far = Math.max(far, at.sub(from).dot(line.direction));
    }
    return far;
  }
  it("gives the same answer as trying every triangle", () => {
    let hits = 0;
    for (const shape of ["man", "ghost", "woman"] as const) for (let i = 0; i < 40; i++) {
      const parts = i % 2 ? (["head"] as const) : (["torso", "arms"] as const), y = people.person(shape).joints[i % 2 ? "neck" : "spine"][1] + 0.05 + (i % 8) * 0.012;
      const from = new Vector3(Math.sin(i) * 0.02, y, 0), way = new Vector3(Math.sin(i * 0.7), Math.sin(i * 1.3) * 0.2, Math.cos(i * 0.7)).normalize();
      const quick = people.touch(shape, [...parts], from, way), far = slow(shape, [...parts], from, way);
      if (far <= 0) continue;
      hits++;
      expect(quick!.far).toBeCloseTo(far, 5);
    }
    expect(hits).toBeGreaterThan(80);
  });
});

describe("a body", () => {
  it("puts its hand where it is told, whatever the elbow does", () => {
    const person = new Person(people, "woman"), long = person.joint("upperL").distanceTo(person.joint("lowerL")) + person.joint("lowerL").distanceTo(person.joint("handL"));
    for (const to of [[0.1, -0.9, 0.1], [0, 0.2, 0.6], [0.4, 0.8, 0.2]]) for (const side of ["L", "R"] as const) {
      person.reach(side, { at: new Vector3(...to), elbow: new Vector3(1, -0.5, 0), fingers: new Vector3(0, 1, 0.1), palm: new Vector3(-1, 0, 0) });
      person.body.updateMatrixWorld(true);
      const hand = new Vector3().setFromMatrixPosition(person.bones[`hand${side}`].matrixWorld).sub(person.joint(`upper${side}`));
      const way = side === "L" ? 1 : -1;
      expect(hand.distanceTo(new Vector3(to[0] * way, to[1], to[2]).multiplyScalar(long))).toBeLessThan(0.002);
    }
  });

  it("puts its foot where it is told, and turns it", () => {
    const person = new Person(people, "strong"), turned = new Quaternion().setFromEuler(new Euler(0.4, 0.3, 0)), ankle = new Vector3(), way = new Quaternion();
    for (const side of ["L", "R"] as const) for (const [x, y, z] of [[0.15, 0.17, 0.3], [0.2, 0.2, -0.3], [0.1, 0.35, 0]]) {
      const to = new Vector3(side === "L" ? x : -x, y, z);
      person.plant(side, to, turned, new Vector3(0, 0, 1));
      person.body.updateMatrixWorld(true);
      expect(ankle.setFromMatrixPosition(person.bones[`foot${side}`].matrixWorld).distanceTo(to)).toBeLessThan(0.002);
      expect(person.bones[`foot${side}`].getWorldQuaternion(way).angleTo(turned)).toBeLessThan(0.01);
      expect(person.bones[`shin${side}`].getWorldPosition(ankle).z).toBeGreaterThan(z / 2 - 0.02); // the knee bends forwards
    }
  });

  it("kneels exactly where the folded skirt expects it", () => {
    const person = new Person(people, "man"), { ankle, foot, knee } = person.legAt("L", KNEEL.thigh, KNEEL.shin, KNEEL.foot, KNEEL.out);
    person.plant("L", ankle, foot, new Vector3(0, 0, 1));
    const planted = ["thighL", "shinL", "footL"].map(name => person.bones[name].quaternion.clone());
    person.leg("L", KNEEL.thigh, KNEEL.shin, KNEEL.foot, KNEEL.out);
    ["thighL", "shinL", "footL"].forEach((name, i) => expect(person.bones[name].quaternion.angleTo(planted[i]), name).toBeLessThan(0.12));
    person.body.updateMatrixWorld(true);
    expect(person.bones.shinL.getWorldPosition(new Vector3()).distanceTo(knee)).toBeLessThan(0.001);
  });

  it("keeps its feet on the ground when the knees bend", () => {
    const person = new Person(people, "man");
    expect(person.sink(0, 0)).toBeCloseTo(0, 3);
    expect(person.sink(-0.4, 0.8)).toBeGreaterThan(0.03);
    expect(person.sink(-0.12, 1.68)).toBeGreaterThan(0.35); // kneeling
  });
});

describe("clothes", () => {
  it("lie outside the body", () => {
    const g = skirt(people, "woman", { kind: "sari", top: 0.92, hem: 0.03 }).attributes.position;
    const index = people.index("legs"), body = people.at("woman");
    const widest = (list: number[]) => Math.max(...list);
    const cloth: number[] = [], skin: number[] = [];
    for (let i = 0; i < g.count; i++) if (Math.abs(g.getY(i) - 0.6) < 0.03) cloth.push(g.getX(i));
    for (const i of index) if (Math.abs(body[i * 3 + 1] - 0.6) < 0.03) skin.push(body[i * 3]);
    expect(widest(cloth)).toBeGreaterThan(widest(skin));
  });
  it("fall round his belly, not through it, when he hangs upside down", () => {
    const waist = people.person("ghost").joints.thighL[1] + 0.07, g = skirt(people, "ghost", { kind: "dhoti", top: waist, hem: 0.6 }), { move, skinWeight, skinIndex } = upended(people, "ghost", g, waist);
    const body = people.at("ghost"), torso = [...new Set(people.index("torso"))], at = g.attributes.position;
    for (let i = 0; i < at.count; i += 7) {
      const x = at.getX(i) + move.getX(i), y = at.getY(i) + move.getY(i), z = at.getZ(i) + move.getZ(i), a = Math.atan2(x, z);
      // How far his body reaches this way at this height.
      const skin = Math.max(0, ...torso.filter(k => Math.abs(body[k * 3 + 1] - y) < 0.012 && Math.abs(Math.atan2(Math.sin(a - Math.atan2(body[k * 3], body[k * 3 + 2])), Math.cos(a - Math.atan2(body[k * 3], body[k * 3 + 2])))) < 0.08).map(k => Math.hypot(body[k * 3], body[k * 3 + 2])));
      expect(Math.hypot(x, z)).toBeGreaterThan(skin);
      expect([0, 1, 2, 3].reduce((sum, c) => sum + skinWeight.getComponent(i, c), 0)).toBeCloseTo(1, 4);
    }
    // The end of the cloth goes with his back, not his legs.
    const legs = ["thighL", "thighR"].map(name => people.names.indexOf(name)), low = Array.from({ length: at.count }, (_, i) => i).filter(i => at.getY(i) < waist - 0.2);
    expect(low.every(i => [0, 1, 2, 3].reduce((sum, c) => sum + (legs.includes(skinIndex.getComponent(i, c)) ? skinWeight.getComponent(i, c) : 0), 0) < 0.5)).toBe(true);
  });
  it("cross from the left shoulder to the right hip", () => {
    const g = sash(people, "man", { wide: 0.1, off: 0.01 }).attributes.position;
    let high = 0, low = 0;
    for (let i = 0; i < g.count; i++) {
      if (g.getY(i) > g.getY(high)) high = i;
      if (g.getY(i) < g.getY(low)) low = i;
    }
    expect(g.getX(high)).toBeGreaterThan(0.03);
    expect(g.getX(low)).toBeLessThan(-0.03);
  });
  it("stay on the shoulder when the arm drops", () => {
    const g = sash(people, "strong", { wide: 0.1, off: 0.02 }), arms = ["upperL", "lowerL", "upperR", "lowerR"].map(name => people.names.indexOf(name));
    expect(Array.from(g.attributes.skinIndex.array).some((bone, k) => g.attributes.skinWeight.array[k] > 0 && arms.includes(bone))).toBe(false);
  });
  it("leave the face and hands bare", () => {
    const edge = inside(people, "man", { bottom: 0.9, sleeve: 0.98, neck: 0.088, dip: 0, thick: 0.01 }), hands = [...people.index("arms")].filter(i => people.weightOn(i, "handL", "handR") > 0.9);
    expect(hands.length).toBeGreaterThan(100);
    expect(hands.every(i => edge(i) < 0)).toBe(true);
  });
});

it("dresses the three suitors exactly alike, so only their voices differ", () => {
  expect(LOOKS.suitor1).toBe(LOOKS.suitor2);
  expect(LOOKS.suitor2).toBe(LOOKS.suitor3);
});
