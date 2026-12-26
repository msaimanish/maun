import {
  Color, ConeGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, SplineCurve, TorusGeometry, Vector2, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { damp, GOLD, locks, mesh } from "./dolls";
import { paint } from "./paint";
import { limb, points, sculpt, wrap, type Path } from "./shape";
import { bumps, fabric, type Surfaces } from "./surfaces";

/** A dead man's eye, lit from inside. The pupil is a slit. */
const eyeball = () => paint(256, 128, pen => {
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, 256, 128);
  const g = pen.createRadialGradient(64, 64, 4, 64, 64, 40);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.55, "#d9722a");
  g.addColorStop(0.7, "#5a1608");
  g.addColorStop(0.8, "#b99a78");
  g.addColorStop(1, "#8d7458");
  pen.fillStyle = g;
  pen.fillRect(0, 0, 256, 128);
  pen.fillStyle = "#000";
  pen.beginPath();
  pen.ellipse(64, 64, 4.5, 15, 0, 0, 7);
  pen.fill();
});

const RIBCAGE = new SplineCurve([[0.02, 0.68], [0.1, 0.7], [0.112, 0.77], [0.078, 0.87], [0.1, 0.96], [0.142, 1.05], [0.152, 1.15], [0.14, 1.23], [0.07, 1.3], [0.048, 1.36], [0.046, 1.46]].map(([r, y]) => new Vector2(r, y)));

/** Skin over bones: ribs in front, a spine behind, and nothing in between. */
const torso = () => wrap(84, 96, (across, up) => {
  const a = (across - 0.5) * Math.PI * 2, away = Math.abs(a), { x: r, y } = RIBCAGE.getPoint(up);
  const chest = Math.min(1, Math.max(0, (y - 0.94) / 0.05)) * Math.min(1, Math.max(0, (1.26 - y) / 0.05));
  const rib = Math.max(0, Math.sin((y + Math.cos(away * 0.9) * 0.045) * 118)) ** 0.7 * Math.min(1, away / 0.3) * (away > 2.7 ? 0.2 : 1);
  const spine = Math.exp(-(((away - Math.PI) / 0.16) ** 2)) * (0.012 + 0.01 * Math.sin(y * 95)), breast = Math.exp(-((a / 0.13) ** 2)) * 0.006;
  const out = r + chest * (0.0145 * rib - 0.006) + spine + breast * chest;
  return [Math.sin(a) * out * 1.12, y, Math.cos(a) * out * 0.8, across * 2, y * 1.6];
});

/** Thin, ash-grey and always amused. His origin is at his feet, so he can hang from them. */
export class BetaalDoll {
  readonly root = new Group();
  readonly head = new Group();
  private hair: { lock: Group; seed: number; axis: Vector3 }[] = [];
  private lift = 0;
  private arms: [Group, Group];
  private legs: [Group, Group];
  private jaw: Mesh;
  private lip: Mesh;
  readonly eyes: MeshBasicMaterial;
  private open = 0;

  constructor(s: Surfaces) {
    const flesh = (across: number, up = across) => {
      const map = s.corpse.map.clone(), normalMap = bumps(s.corpse, across, up);
      map.repeat.set(across, up);
      return new MeshStandardMaterial({ map, normalMap, normalScale: new Vector2(0.9, 0.9), roughness: 0.62, emissive: "#071512" });
    };
    const skin = flesh(1), bony = (long: number, thick: number) => (t: number) => thick * (0.74 + 0.42 * Math.exp(-(((t - 0.5) / 0.09) ** 2)) + 0.3 * Math.exp(-((t / 0.09) ** 2)) + 0.22 * Math.exp(-(((t - 1) / 0.1) ** 2)) + 0.16 * Math.sin(t * 6.28 * 2 - 0.6)) * long;
    this.root.add(mesh(torso(), skin));

    // What is left of a red burial cloth.
    const rag = mesh(wrap(70, 14, (across, up) => {
      const a = across * Math.PI * 2, torn = 0.1 * Math.abs(Math.sin(a * 5.3 + 1) * Math.sin(a * 2.1)) + 0.05 * Math.abs(Math.sin(a * 13));
      const y = 0.83 - up * (0.33 - torn), r = 0.105 + up * 0.075 + Math.sin(a * 9 + up * 2) * 0.014 * up;
      return [Math.sin(a) * r * 1.08, y, Math.cos(a) * r * 0.86, across, up * 0.4];
    }), fabric(s, "#6a1512", { side: DoubleSide, roughness: 0.95 }));
    this.root.add(rag, mesh(limb(points([[0.1, 0.82, 0.03], [0, 0.815, 0.1], [-0.1, 0.82, 0.03], [-0.06, 0.825, -0.08], [0.06, 0.825, -0.08], [0.1, 0.82, 0.03]]), () => 0.014, { sides: 8, rings: 30, gnarl: 0.2 }), fabric(s, "#3d0c0a")));

    const foot = mergeGeometries([
      new SphereGeometry(1, 18, 12).scale(0.04, 0.028, 0.085).translate(0, 0, 0.03),
      ...[-2, -1, 0, 1, 2].map(i => limb(points([[i * 0.015, 0, 0.09], [i * 0.02, 0.012, 0.125], [i * 0.022, -0.012, 0.155]]), t => 0.0115 - t * 0.006, { sides: 6, rings: 6 })),
    ].map(g => { g.deleteAttribute("uv"); return g; }));
    const plain = new MeshStandardMaterial({ color: "#8d9484", roughness: 0.62, emissive: "#071512" });
    this.legs = [1, -1].map(side => {
      const leg = new Group();
      leg.position.set(side * 0.078, 0.74, 0);
      leg.add(mesh(limb(points([[0, 0.02, 0], [side * 0.03, -0.18, 0.02], [side * 0.05, -0.34, 0.045], [side * 0.035, -0.52, 0.015], [side * 0.02, -0.69, 0]]), bony(1, 0.042), { sides: 16, rings: 34, tile: 0.35 }), skin), mesh(foot, plain, side * 0.02, -0.705, 0.02));
      this.root.add(leg);
      return leg;
    }) as [Group, Group];

    const hand = mergeGeometries([
      new SphereGeometry(1, 16, 12).scale(0.032, 0.042, 0.016),
      ...[-1.5, -0.5, 0.5, 1.5].map(i => limb(points([[i * 0.014, -0.03, 0], [i * 0.022, -0.09, 0.016], [i * 0.025, -0.145, 0.004], [i * 0.024, -0.185 + Math.abs(i) * 0.012, -0.026]]), t => (0.0098 - 0.0035 * t + 0.002 * Math.sin(t * 19)) * (t > 0.8 ? 1 - (t - 0.8) * 4.4 : 1), { sides: 7, rings: 16 })),
      limb(points([[0.024, -0.005, 0], [0.056, -0.04, 0.02], [0.066, -0.095, 0.012]]), t => 0.0105 - 0.0075 * t, { sides: 7, rings: 9 }),
    ].map(g => { g.deleteAttribute("uv"); return g; }));
    this.arms = [1, -1].map(side => {
      const arm = new Group();
      arm.position.set(side * 0.155, 1.235, 0);
      arm.add(mesh(limb(points([[-side * 0.03, 0.01, 0], [side * 0.07, -0.14, 0.005], [side * 0.11, -0.29, 0.02], [side * 0.09, -0.45, 0.08], [side * 0.05, -0.61, 0.14]]), bony(1, 0.031), { sides: 14, rings: 34, tile: 0.35 }), skin));
      const claw = mesh(hand, plain, side * 0.047, -0.645, 0.155);
      claw.scale.x = -side;
      claw.rotation.set(-0.3, side * 0.5, 0);
      arm.add(claw);
      this.root.add(arm);
      return arm;
    }) as [Group, Group];

    this.head.position.set(0, 1.5, 0.02);
    const skull = mesh(sculpt(0.215, [0.92, 1.16, 0.98], [
      [0.36, 0.06, 0.19, 0.16, -0.25], [0.32, 0.29, 0.22, 0.075, 0.1], [0, 0.22, 0.1, 0.07, 0.05], // deep sockets under a heavy brow
      [0, -0.03, 0.055, 0.16, 0.13], [0, -0.2, 0.06, 0.07, 0.25], [0, -0.29, 0.05, 0.05, 0.16], [0.09, -0.24, 0.045, 0.045, 0.09], // a hooked nose
      [0.52, -0.14, 0.18, 0.09, 0.1], [0.5, -0.47, 0.17, 0.2, -0.17], // cheekbones, and hollows below them
      [0, -0.5, 0.27, 0.07, 0.02], [0, -0.9, 0.12, 0.12, 0.17], [0.24, -0.44, 0.03, 0.14, -0.035],
      [0, 0.42, 0.5, 0.02, 0.012], [0, 0.5, 0.45, 0.02, 0.012], [0, 0.58, 0.4, 0.02, 0.01], // a wrinkled forehead
    ], 0.36, 0.004), flesh(3, 2));
    this.head.add(skull);

    this.eyes = new MeshBasicMaterial({ color: new Color(1.9, 0.95, 0.2), map: eyeball() });
    const shade = new MeshStandardMaterial({ color: "#2c302a", roughness: 0.7, side: DoubleSide }), black = new MeshStandardMaterial({ color: "#0b0809", roughness: 0.55, map: s.hair.map, normalMap: s.hair.normalMap });
    for (const side of [1, -1]) {
      const socket = new Group();
      socket.position.set(side * 0.078, 0.016, 0.142);
      const lid = new SphereGeometry(0.048, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), upper = mesh(lid, shade), lower = mesh(lid, shade);
      upper.rotation.set(-0.36, 0, side * 0.26); // always frowning
      lower.scale.y = -1;
      lower.rotation.x = 0.5;
      socket.add(new Mesh(new SphereGeometry(0.0445, 28, 20), this.eyes), upper, lower);
      this.head.add(socket);
      const brow: Path[] = [0, 1, 2].map(i => [[side * 0.022, 0.05 + i * 0.006, 0.232], [side * 0.075, 0.083 + i * 0.006, 0.212], [side * 0.14, 0.112 + i * 0.008, 0.16]]);
      this.head.add(mesh(locks(brow, 0.0055, 5, 0.009, side + 3), black));
      const ear = mesh(sculpt(0.06, [0.35, 1.35, 0.7], [], 0, 0.02), plain, side * 0.2, 0.012, -0.02);
      ear.rotation.set(-0.2, side * -0.3, side * -0.32);
      this.head.add(ear, mesh(new ConeGeometry(0.024, 0.09, 10), plain, side * 0.226, 0.09, -0.034), mesh(new TorusGeometry(0.03, 0.005, 8, 22), GOLD, side * 0.212, -0.088, -0.01));
    }

    // A mouth that opens on dark, with old teeth.
    this.jaw = mesh(new SphereGeometry(0.075, 28, 18).scale(1, 0.44, 0.42), new MeshPhysicalMaterial({ color: "#1c0304", roughness: 0.35, clearcoat: 0.7 }), 0, -0.122, 0.172);
    const ivory = new MeshPhysicalMaterial({ color: "#b9a67a", roughness: 0.35, clearcoat: 0.5 });
    for (let i = -4; i <= 4; i++) {
      const long = Math.abs(i) === 2 ? 0.04 : 0.021 + ((i * 7 + 40) % 5) * 0.0015, a = i * 0.24;
      if (i !== 1) this.jaw.add(mesh(new ConeGeometry(0.0082, long, 7).rotateX(Math.PI), ivory, Math.sin(a) * 0.068, 0.021 - long * 0.35, Math.cos(a) * 0.032));
      if (i % 2) this.jaw.add(mesh(new ConeGeometry(0.0075, 0.019, 7), ivory, Math.sin(a) * 0.06, -0.022, Math.cos(a) * 0.028));
    }
    this.lip = mesh(limb(points([[-0.082, 0.012, 0.142], [-0.045, -0.006, 0.187], [0, -0.012, 0.202], [0.045, -0.006, 0.187], [0.082, 0.012, 0.142]]), t => 0.0095 * Math.sin(Math.PI * (0.12 + t * 0.76)), { sides: 9, rings: 18 }), new MeshStandardMaterial({ color: "#4a3b38", roughness: 0.6 }), 0, -0.137, 0);
    this.head.add(this.jaw, this.lip);

    for (let i = 0; i < 38; i++) {
      const a = Math.PI * (0.25 + (i / 37) * 1.5), r = 0.18, long = 0.5 + ((i * 37) % 11) / 18, out = 0.1 + ((i * 13) % 7) / 55, bend = Math.sin(i * 2.4) * 0.05;
      const lock = new Group(), sin = Math.sin(a), cos = Math.cos(a);
      lock.position.set(sin * r * 0.78, 0.13, cos * r * 0.78);
      const path: Path = [[0, 0, 0], [sin * out, -0.1, cos * out], [sin * out * 1.15 + cos * bend, -long * 0.5, cos * out * 1.15 - sin * bend], [sin * out * 0.8 - cos * bend, -long, cos * out * 0.85 + sin * bend]];
      lock.add(mesh(locks([path], 0.0072, 9, 0.022, i + 1), black));
      this.head.add(lock);
      this.hair.push({ lock, seed: i * 1.7, axis: new Vector3(-cos, 0, sin) });
    }
    this.head.add(mesh(new SphereGeometry(0.217, 40, 22, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(0.95, 1.13, 1).rotateX(-0.42), black, 0, 0.018, -0.014));
    this.root.add(this.head);
  }

  /** Where the player is pointing, from -1 to 1. He watches it. */
  readonly gaze = new Vector2();

  update(dt: number, time: number, mode: "hang" | "ride" | "fly" | "stand", talking: boolean) {
    const word = talking ? Math.max(0, Math.sin(time * 13) * 0.6 + Math.sin(time * 7.3) * 0.5 + 0.15) : 0;
    this.open = damp(this.open, word, 18, dt);
    this.jaw.scale.set(1 + this.open * 0.06, 0.5 + this.open * 1.3, 1);
    this.lip.position.y = -0.137 - this.open * 0.04;
    this.head.rotation.set(
      (mode === "ride" ? 0.02 : mode === "hang" ? -0.2 : 0) + Math.sin(time * 1.1) * 0.05 + this.open * 0.06 + this.gaze.y * 0.3,
      Math.sin(time * 0.7) * 0.12 - this.gaze.x * 0.55, Math.sin(time * 0.9 + 1) * 0.12,
    );
    // Upside down, his hair falls the other way.
    this.lift = damp(this.lift, mode === "hang" ? 2.85 : mode === "fly" ? 1.2 : 0, 4, dt);
    for (const { lock, seed, axis } of this.hair) lock.quaternion.setFromAxisAngle(axis, this.lift + Math.sin(time * 1.6 + seed) * 0.07);
    const arms = { hang: [2.75, 0.25], ride: [0.72, 0.2], fly: [2.6, 0.7], stand: [1.2, -0.3] }[mode];
    this.arms.forEach((arm, i) => {
      const side = i ? -1 : 1;
      arm.rotation.x = damp(arm.rotation.x, -arms[0] + Math.sin(time * 1.4 + i) * 0.05, 5, dt);
      arm.rotation.z = damp(arm.rotation.z, side * arms[1], 5, dt);
    });
    this.legs.forEach((leg, i) => {
      const side = i ? -1 : 1;
      leg.rotation.x = damp(leg.rotation.x, mode === "ride" ? -0.8 - i * 0.12 : mode === "fly" ? 0.4 + i * 0.3 : 0, 6, dt);
      leg.rotation.z = damp(leg.rotation.z, mode === "ride" ? 0.12 + side * 0.3 : 0, 6, dt);
    });
  }
}
