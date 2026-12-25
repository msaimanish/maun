import {
  Color, ConeGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, SphereGeometry, TorusGeometry, Vector3,
} from "three";
import { damp, mesh, tube } from "./dolls";
import { paint } from "./paint";

const ASH = "#a9b8a6";
const bone = () => new MeshPhysicalMaterial({ color: ASH, roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.35, emissive: "#0d2a26" });

const ribs = () => paint(512, 512, pen => {
  pen.fillStyle = ASH;
  pen.fillRect(0, 0, 512, 512);
  pen.strokeStyle = "rgb(24 40 38 / 0.75)";
  pen.lineCap = "round";
  for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
    pen.lineWidth = 9 - i * 0.7;
    pen.beginPath();
    pen.moveTo(128 + side * 6, 150 + i * 34);
    pen.quadraticCurveTo(128 + side * 60, 140 + i * 34, 128 + side * 96, 186 + i * 34);
    pen.stroke();
  }
  pen.fillStyle = "#7c1717";
  pen.fillRect(0, 440, 512, 72);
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
  readonly eyes: MeshBasicMaterial;
  private open = 0;

  constructor() {
    const skin = bone();
    const chest = mesh(new SphereGeometry(0.2, 32, 24).scale(1, 1.6, 0.78), new MeshPhysicalMaterial({ map: ribs(), roughness: 0.5, clearcoat: 0.4, emissive: "#0d2a26" }), 0, 1.02);
    const rag = mesh(new ConeGeometry(0.2, 0.34, 18, 1, true).rotateX(0), new MeshPhysicalMaterial({ color: "#7c1717", roughness: 0.8, side: 2 }), 0, 0.72);
    this.root.add(chest, rag);

    this.legs = [1, -1].map(side => {
      const leg = new Group();
      leg.position.set(side * 0.09, 0.74, 0);
      leg.add(tube([[0, 0, 0], [side * 0.05, -0.3, 0.05], [side * 0.02, -0.68, 0]], 0.043, skin), mesh(new SphereGeometry(0.06, 14, 10).scale(1, 0.6, 1.7), skin, side * 0.02, -0.71, 0.05));
      this.root.add(leg);
      return leg;
    }) as [Group, Group];
    this.arms = [1, -1].map(side => {
      const arm = new Group();
      arm.position.set(side * 0.19, 1.24, 0);
      arm.add(tube([[0, 0, 0], [side * 0.12, -0.26, 0.02], [side * 0.05, -0.62, 0.14]], 0.036, skin), mesh(new SphereGeometry(0.052, 14, 10), skin, side * 0.05, -0.64, 0.15));
      for (let i = -1; i <= 1; i++) arm.add(tube([[side * 0.05, -0.66, 0.16], [side * 0.05 + i * 0.045, -0.75, 0.2], [side * 0.05 + i * 0.05, -0.83, 0.17]], 0.012, skin, 6));
      this.root.add(arm);
      return arm;
    }) as [Group, Group];

    const dark = new MeshPhysicalMaterial({ color: "#0b0809", roughness: 0.6, clearcoat: 0.3 });
    this.head.position.set(0, 1.5, 0.02);
    this.head.add(mesh(new SphereGeometry(0.225, 36, 28).scale(0.95, 1.12, 0.96), skin), mesh(new ConeGeometry(0.035, 0.13, 10).rotateX(-0.4), skin, 0, -0.01, 0.225));
    this.eyes = new MeshBasicMaterial({ color: new Color(1.9, 0.95, 0.2) });
    const pupil = new MeshBasicMaterial({ color: "#120400" });
    for (const side of [1, -1]) {
      this.head.add(mesh(new SphereGeometry(0.073, 20, 14).scale(1, 0.85, 0.45), dark, side * 0.09, 0.045, 0.178));
      this.head.add(mesh(new SphereGeometry(0.052, 20, 14).scale(1.1, 0.8, 0.5), this.eyes, side * 0.09, 0.045, 0.2));
      this.head.add(mesh(new SphereGeometry(0.015, 10, 8), pupil, side * 0.085, 0.045, 0.227));
      const brow = tube([[side * 0.03, 0.1, 0.215], [side * 0.09, 0.145, 0.2], [side * 0.17, 0.15, 0.14]], 0.016, dark, 6);
      const ear = mesh(new ConeGeometry(0.05, 0.2, 10), skin, side * 0.245, 0.05, 0);
      ear.rotation.z = -side * 1.0;
      this.head.add(brow, ear, mesh(new TorusGeometry(0.035, 0.009, 6, 16), new MeshPhysicalMaterial({ color: "#f0a92c", metalness: 0.8, roughness: 0.3 }), side * 0.25, -0.04, 0.02));
    }
    this.jaw = mesh(new SphereGeometry(0.1, 24, 16).scale(1, 0.42, 0.5), new MeshPhysicalMaterial({ color: "#3a0507", roughness: 0.4, clearcoat: 0.8 }), 0, -0.115, 0.168);
    const teeth = lacquerWhite();
    for (const side of [1, -1]) this.jaw.add(mesh(new ConeGeometry(0.014, 0.05, 8).rotateX(Math.PI), teeth, side * 0.055, 0.02, 0.045));
    this.head.add(this.jaw);

    for (let i = 0; i < 26; i++) {
      const a = Math.PI * (0.27 + (i / 25) * 1.46), r = 0.19, long = 0.55 + ((i * 37) % 10) / 20;
      const lock = new Group();
      lock.position.set(Math.sin(a) * r * 0.75, 0.15, Math.cos(a) * r * 0.75);
      const out = 0.14 + ((i * 13) % 7) / 60;
      lock.add(tube([[0, 0, 0], [Math.sin(a) * out, -0.1, Math.cos(a) * out], [Math.sin(a) * out * 1.1, -long * 0.55, Math.cos(a) * out * 1.1], [Math.sin(a) * out * 0.7, -long, Math.cos(a) * out * 0.8]], 0.025, dark, 5));
      this.head.add(lock);
      this.hair.push({ lock, seed: i * 1.7, axis: new Vector3(-Math.cos(a), 0, Math.sin(a)) });
    }
    this.head.add(mesh(new SphereGeometry(0.235, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.42).rotateX(-0.35), dark, 0, 0.03, -0.012));
    this.root.add(this.head);
    this.root.traverse(o => { if (o instanceof Mesh) o.castShadow = true; });
  }

  update(dt: number, time: number, mode: "hang" | "ride" | "fly" | "stand", talking: boolean) {
    const word = talking ? Math.max(0, Math.sin(time * 13) * 0.6 + Math.sin(time * 7.3) * 0.5 + 0.15) : 0;
    this.open = damp(this.open, word, 18, dt);
    this.jaw.scale.set(1 + this.open * 0.08, 0.55 + this.open * 1.25, 1);
    this.head.rotation.set(
      (mode === "ride" ? 0.02 : mode === "hang" ? -0.2 : 0) + Math.sin(time * 1.1) * 0.05 + this.open * 0.06,
      Math.sin(time * 0.7) * 0.12, Math.sin(time * 0.9 + 1) * 0.12,
    );
    // Upside down, his hair falls the other way.
    this.lift = damp(this.lift, mode === "hang" ? 2.85 : mode === "fly" ? 1.2 : 0, 4, dt);
    for (const { lock, seed, axis } of this.hair) lock.quaternion.setFromAxisAngle(axis, this.lift + Math.sin(time * 1.6 + seed) * 0.07);
    const arms = { hang: [2.75, 0.25], ride: [1.15, -0.12], fly: [2.6, 0.7], stand: [1.2, -0.3] }[mode];
    this.arms.forEach((arm, i) => {
      const side = i ? -1 : 1;
      arm.rotation.x = damp(arm.rotation.x, -arms[0] + Math.sin(time * 1.4 + i) * 0.05, 5, dt);
      arm.rotation.z = damp(arm.rotation.z, side * arms[1], 5, dt);
    });
    this.legs.forEach((leg, i) => {
      const side = i ? -1 : 1;
      leg.rotation.x = damp(leg.rotation.x, mode === "ride" ? -1.35 : mode === "fly" ? 0.4 + i * 0.3 : 0, 6, dt);
      leg.rotation.z = damp(leg.rotation.z, mode === "ride" ? side * 0.42 : 0, 6, dt);
    });
  }
}

function lacquerWhite() {
  return new MeshPhysicalMaterial({ color: "#fff4d8", roughness: 0.3, clearcoat: 0.8 });
}
