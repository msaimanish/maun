import {
  BoxGeometry, BufferAttribute, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Color, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3,
} from "three";
import type { Prop } from "../../lib/staging";
import { GOLD, lacquer, tube } from "./stuff";
import { paint } from "./paint";
import { mesh, limb, points, sculpt } from "./shape";
import type { Surfaces } from "./surfaces";

export type Thing = { root: Group; update?: (time: number, dt: number) => void };

/** A cut block. The texture keeps its size, however big the block is. */
function block(w: number, h: number, d: number) {
  const g = new BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const side = Math.abs(n.getX(i)) > 0.5, top = Math.abs(n.getY(i)) > 0.5;
    uv.setXY(i, uv.getX(i) * (side ? d : w) * 0.42 + w * 0.37, uv.getY(i) * (top ? d : h) * 0.42 + h * 0.53);
  }
  return g;
}

function temple(s: Surfaces): Thing {
  const old = (color: string) => new MeshStandardMaterial({ map: s.stone.map, normalMap: s.stone.normalMap, color, roughness: 0.93 });
  const root = new Group(), stone = old("#e8c4a4"), red = old("#c9654a"), pale = old("#ffe2b8");
  root.add(mesh(block(3.4, 0.24, 2), stone, 0, 0.12), mesh(block(2.9, 0.22, 1.7), red, 0, 0.35), mesh(block(2, 1.35, 1.2), stone, 0, 1.13));
  for (const x of [-1.2, -0.72, 0.72, 1.2]) root.add(mesh(new CylinderGeometry(0.075, 0.1, 1.35, 14), pale, x, 1.13, 0.68));
  // Each storey is a little smaller than the one below.
  for (let i = 0; i < 6; i++) {
    const w = 2.7 - i * 0.4, y = 1.9 + i * 0.34;
    root.add(mesh(block(w, 0.2, w * 0.56), i % 2 ? red : stone, 0, y), mesh(block(w * 0.88, 0.14, w * 0.5), stone, 0, y + 0.17));
    for (let k = 0; k < 7 - i; k++) root.add(mesh(new SphereGeometry(0.07, 10, 8), GOLD, (k / Math.max(1, 6 - i) - 0.5) * w * 0.92, y + 0.13, w * 0.28));
  }
  root.add(mesh(new SphereGeometry(0.17, 18, 14), GOLD, 0, 4.02), mesh(new ConeGeometry(0.07, 0.36, 12), GOLD, 0, 4.28));
  const glow = new Mesh(new PlaneGeometry(0.72, 1.05), new MeshBasicMaterial({ color: new Color(2.1, 1.5, 1.1), map: paint(128, 192, pen => {
    // A lamp burning deep inside.
    const g = pen.createRadialGradient(64, 132, 2, 64, 132, 118);
    for (const [at, colour] of [[0, "#ffe9b0"], [0.12, "#ffb347"], [0.4, "#8a3a0c"], [0.75, "#2a0f05"], [1, "#0c0402"]] as const) g.addColorStop(at, colour);
    pen.fillStyle = g;
    pen.fillRect(0, 0, 128, 192);
  }) }));
  glow.position.set(0, 0.99, 0.62);
  root.add(glow);
  return { root };
}

function river(): Thing {
  const material = new ShaderMaterial({
    transparent: true, uniforms: { time: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform float time; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 p = vUv*vec2(9.,24.); float w = n(p+vec2(sin(time*.4),-time*1.4))*.6+n(p*2.2+vec2(0.,-time*2.3))*.4;
        float edge = vUv.x + (n(vec2(vUv.y*9.,3.))-.5)*.16; float bank = smoothstep(0.,.13,edge)*smoothstep(1.,.87,edge)*smoothstep(0.,.1,vUv.y)*smoothstep(1.,.85,vUv.y);
        vec3 c = mix(vec3(.004,.016,.024), vec3(.014,.042,.055), w) + vec3(1.,.6,.26)*pow(smoothstep(.6,.95,w),2.)*.75;
        c += vec3(.75,.6,.42)*(1.-smoothstep(0.,.05,abs(edge-.13)))*.12;
        gl_FragColor = vec4(c, bank); }`,
  });
  const root = new Group(), water = new Mesh(new PlaneGeometry(2.3, 11).rotateX(-Math.PI / 2), material);
  water.position.y = 0.035;
  root.add(water);
  return { root, update: time => { material.uniforms.time.value = time; } };
}

const charred = (s: Surfaces) => new MeshStandardMaterial({ map: s.bark.map, normalMap: s.bark.normalMap, color: "#7d6a5e", roughness: 0.95 });
const LOG = (long: number, thick: number) => limb(points([[0, -long / 2, 0], [thick * 0.3, 0, thick * 0.2], [0, long / 2, 0]]), t => thick * (0.92 + 0.16 * t), { sides: 12, rings: 8, gnarl: 0.14, tile: 0.4 });

function ashes(s: Surfaces): Thing {
  const root = new Group(), ash = new MeshStandardMaterial({ color: "#a39d94", roughness: 1, normalMap: s.soil.normalMap });
  root.add(mesh(sculpt(0.42, [1.25, 0.42, 0.95], [], 0, 0.035), ash));
  const log = charred(s);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, stick = mesh(LOG(0.75, 0.05), log, Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.36);
    stick.rotation.set(Math.PI / 2, 0, a + 0.5);
    root.add(stick);
  }
  for (const [x, z] of [[-0.12, 0.2], [0.18, 0.12], [0.02, 0.3], [0.3, 0.25]]) {
    root.add(mesh(new SphereGeometry(0.035, 8, 6), new MeshBasicMaterial({ color: new Color(2.4, 0.5, 0.08) }), x, 0.14, z));
  }
  return { root };
}

/** A cobra: thick in the middle, thin at the tail, with its hood spread. */
function snake(): Thing {
  const skin = lacquer("#ffffff", paint(256, 1024, pen => {
    pen.fillStyle = "#4a3a20";
    pen.fillRect(0, 0, 256, 1024);
    for (let row = 0; row < 86; row++) for (let i = 0; i < 17; i++) {
      // Rows of scales, in soft dark bands.
      const x = i * 16 + (row % 2) * 8, y = row * 12, band = Math.sin(row * 0.62) > 0.45, light = 26 + ((i * 7 + row * 13) % 9);
      pen.fillStyle = `hsl(36 38% ${band ? light * 0.45 : light}%)`;
      pen.beginPath();
      pen.ellipse(x, y, 7.4, 8.2, 0, 0, 7);
      pen.fill();
    }
  }));
  const root = new Group(), rings = 46, sides = 12;
  const path = (time: number) => Array.from({ length: 13 }, (_, i) => {
    const s = i / 12, rear = Math.max(0, s - 0.68) / 0.32;
    return new Vector3(-0.95 + s * 1.22, 0.045 + rear ** 1.3 * 0.44, Math.sin(s * 11 - time * 3.4) * 0.15 * (1 - rear * 0.85));
  });
  const thick = (t: number) => 0.004 + 0.046 * Math.min(1, t * 2.4) ** 0.8 - 0.012 * Math.max(0, t - 0.75) * 4;
  const shape = (time: number) => limb(path(time), thick, { sides, rings, tile: 0.5 });
  const body = mesh(shape(0), skin), head = new Group();
  const hood = mesh(new SphereGeometry(0.12, 28, 18).scale(0.2, 1.25, 0.95), skin, -0.035, -0.11);
  head.add(mesh(new SphereGeometry(0.056, 24, 16).scale(1.5, 0.68, 0.95), skin, 0.02, 0.012), hood);
  for (const z of [0.036, -0.036]) head.add(mesh(new SphereGeometry(0.0105, 12, 8), new MeshStandardMaterial({ color: "#120a04", roughness: 0.08 }), 0.058, 0.026, z));
  const tongue = new MeshBasicMaterial({ color: "#8a1420" });
  for (const z of [0.018, -0.018]) head.add(tube([[0.09, 0, 0], [0.14, -0.006, 0], [0.175, 0.002, z]], 0.0028, tongue, 5));
  root.add(body, head);
  return {
    root, update(time) {
      const next = shape(time);
      for (const name of ["position", "normal"]) (body.geometry.attributes[name] as BufferAttribute).copy(next.attributes[name] as BufferAttribute).needsUpdate = true;
      next.dispose();
      head.position.copy(path(time)[12]);
    },
  };
}

/** One trail of large feet and one of small, leading away. */
function prints(): Thing {
  const root = new Group(), dent = new MeshBasicMaterial({ color: "#4a2a12", transparent: true, depthWrite: false });
  const sand = new Mesh(new CircleGeometry(2.1, 48).rotateX(-Math.PI / 2).scale(1, 1, 0.55), new MeshStandardMaterial({
    transparent: true, roughness: 1, side: DoubleSide, map: paint(256, 256, pen => {
      const g = pen.createRadialGradient(128, 128, 20, 128, 128, 128);
      g.addColorStop(0, "rgb(158 116 70 / 1)");
      g.addColorStop(0.65, "rgb(146 104 62 / 0.9)");
      g.addColorStop(1, "rgb(130 90 52 / 0)");
      pen.fillStyle = g;
      pen.fillRect(0, 0, 256, 256);
    }),
  }));
  sand.position.y = 0.03;
  sand.receiveShadow = true;
  root.add(sand);
  const foot = (x: number, z: number, s: number, side: number) => {
    const g = new Group(), pad = (px: number, pz: number, rx: number, rz: number) => {
      const m = new Mesh(new CircleGeometry(1, 20).rotateX(-Math.PI / 2).scale(rx, 1, rz), dent);
      m.position.set(px, 0, pz);
      m.renderOrder = 3; // always on top of the sand
      g.add(m);
    };
    pad(-0.1, 0, 0.055, 0.05);
    pad(-0.03, side * -0.006, 0.085, 0.036);
    pad(0.05, side * 0.008, 0.075, 0.06);
    for (let i = 0; i < 5; i++) pad(0.155 - Math.abs(i - 1) * 0.012, side * (0.048 - i * 0.025), 0.024 - i * 0.002, 0.0135);
    g.position.set(x, 0.042, z);
    g.scale.setScalar(s);
    root.add(g);
  };
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1;
    foot(-1.4 + i * 0.53, -0.3 + side * 0.1, 1.5, side);
    foot(-1.25 + i * 0.5, 0.36 + side * 0.065, 0.85, side);
  }
  return { root };
}

function eyes(): Thing {
  const root = new Group(), glow = new MeshBasicMaterial({ color: new Color(3, 1.1, 0.15) });
  const pairs = [[0, 1.5, -1.6], [-1, 1.05, 1.7], [-1.5, 2.2, 0.4]].map(([x, y, z], i) => {
    const pair = new Group();
    for (let k = 0; k < 2; k++) pair.add(new Mesh(new SphereGeometry(0.05, 14, 10).scale(1.15, 0.75, 0.6), glow));
    pair.children.forEach((e, k) => { e.position.x = k ? 0.11 : -0.11; });
    pair.position.set(x, y, z);
    pair.rotation.y = 1.6;
    root.add(pair);
    return { pair, i };
  });
  return { root, update: time => pairs.forEach(({ pair, i }) => { pair.scale.y = Math.sin(time * 1.9 + i * 2.1) > 0.93 ? 0.06 : 1; }) };
}

/** Old fires still burning at the edge of the cremation ground. */
export function pyre(s: Surfaces): Group {
  const root = new Group(), log = charred(s), wood = LOG(1.3, 0.07);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
    const stick = mesh(wood, log, row % 2 ? 0 : -0.3 + i * 0.2, 0.08 + row * 0.13, row % 2 ? -0.3 + i * 0.2 : 0);
    if (row % 2) stick.rotation.z = Math.PI / 2;
    else stick.rotation.x = Math.PI / 2;
    root.add(stick);
  }
  return root;
}

export const PROPS: Record<Prop, (surfaces: Surfaces) => Thing> = { temple, river, ashes, snake, prints, eyes };
