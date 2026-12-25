import {
  BoxGeometry, BufferAttribute, CatmullRomCurve3, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Color, PlaneGeometry, ShaderMaterial, SphereGeometry, TubeGeometry, Vector3,
} from "three";
import type { Prop } from "../../lib/staging";
import { GOLD, lacquer, mesh, tube } from "./dolls";
import { paint } from "./paint";

export type Thing = { root: Group; update?: (time: number, dt: number) => void };

function temple(): Thing {
  const root = new Group(), stone = new MeshStandardMaterial({ color: "#9a6a48", roughness: 0.85 }), red = lacquer("#a62a18");
  root.add(mesh(new BoxGeometry(3.4, 0.24, 2), stone, 0, 0.12), mesh(new BoxGeometry(2.9, 0.22, 1.7), red, 0, 0.35), mesh(new BoxGeometry(2, 1.35, 1.2), stone, 0, 1.13));
  for (const x of [-1.2, -0.72, 0.72, 1.2]) root.add(mesh(new CylinderGeometry(0.075, 0.1, 1.35, 14), lacquer("#d99a2b"), x, 1.13, 0.68));
  // Each storey is a little smaller than the one below.
  for (let i = 0; i < 6; i++) {
    const w = 2.7 - i * 0.4, y = 1.9 + i * 0.34;
    root.add(mesh(new BoxGeometry(w, 0.2, w * 0.56), i % 2 ? red : stone, 0, y), mesh(new BoxGeometry(w * 0.88, 0.14, w * 0.5), stone, 0, y + 0.17));
    for (let k = 0; k < 7 - i; k++) root.add(mesh(new SphereGeometry(0.07, 10, 8), GOLD, (k / Math.max(1, 6 - i) - 0.5) * w * 0.92, y + 0.13, w * 0.28));
  }
  root.add(mesh(new SphereGeometry(0.17, 18, 14), GOLD, 0, 4.02), mesh(new ConeGeometry(0.07, 0.36, 12), GOLD, 0, 4.28));
  const glow = new Mesh(new PlaneGeometry(0.72, 1.05), new MeshBasicMaterial({ color: new Color(2.2, 1, 0.25) }));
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
        vec3 c = mix(vec3(.005,.05,.075), vec3(.02,.12,.15), w) + vec3(1.,.72,.36)*pow(smoothstep(.62,.95,w),2.)*.9;
        c += vec3(.5,.8,.8)*(1.-smoothstep(0.,.05,abs(edge-.13)))*.12;
        gl_FragColor = vec4(c, bank); }`,
  });
  const root = new Group(), water = new Mesh(new PlaneGeometry(2.3, 11).rotateX(-Math.PI / 2), material);
  water.position.y = 0.035;
  root.add(water);
  return { root, update: time => { material.uniforms.time.value = time; } };
}

function ashes(): Thing {
  const root = new Group(), ash = new MeshStandardMaterial({ color: "#8d8983", roughness: 1 });
  root.add(mesh(new SphereGeometry(0.42, 28, 12, 0, 7, 0, Math.PI / 2).scale(1.25, 0.42, 0.95), ash));
  const log = lacquer("#2a1710");
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, stick = mesh(new CylinderGeometry(0.045, 0.055, 0.75, 9), log, Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.36);
    stick.rotation.set(Math.PI / 2, 0, a + 0.5);
    root.add(stick);
  }
  for (const [x, z] of [[-0.12, 0.2], [0.18, 0.12], [0.02, 0.3], [0.3, 0.25]]) {
    root.add(mesh(new SphereGeometry(0.035, 8, 6), new MeshBasicMaterial({ color: new Color(2.4, 0.5, 0.08) }), x, 0.14, z));
  }
  return { root };
}

function snake(): Thing {
  const root = new Group(), N = 46, skin = lacquer("#2f6b3a", paint(64, 512, pen => {
    pen.fillStyle = "#2f6b3a";
    pen.fillRect(0, 0, 64, 512);
    for (let y = 0; y < 512; y += 32) {
      pen.fillStyle = "#e8b431";
      pen.fillRect(0, y, 64, 11);
      pen.fillStyle = "#0f2a17";
      pen.fillRect(0, y + 11, 64, 5);
    }
  }));
  const path = (time: number) => new CatmullRomCurve3(Array.from({ length: 11 }, (_, i) => {
    const s = i / 10, rear = Math.max(0, s - 0.7) / 0.3;
    return new Vector3(-0.75 + s * 1.05, 0.05 + rear ** 1.4 * 0.42, Math.sin(s * 11 - time * 3.4) * 0.14 * (1 - rear * 0.8));
  }));
  const body = mesh(new TubeGeometry(path(0), N, 0.05, 10), skin), head = new Group();
  head.add(mesh(new SphereGeometry(0.075, 18, 12).scale(1.35, 0.75, 1), skin), mesh(new SphereGeometry(0.12, 18, 12).scale(0.3, 1.1, 1.15), skin, -0.06, -0.07));
  for (const z of [0.045, -0.045]) head.add(mesh(new SphereGeometry(0.017, 8, 6), new MeshBasicMaterial({ color: new Color(2.5, 0.9, 0.1) }), 0.06, 0.03, z));
  head.add(tube([[0.09, -0.01, 0], [0.15, -0.015, 0], [0.19, 0, 0.02]], 0.006, new MeshBasicMaterial({ color: "#d01818" }), 5));
  root.add(body, head);
  return {
    root, update(time) {
      const curve = path(time), next = new TubeGeometry(curve, N, 0.05, 10);
      (body.geometry.attributes.position as BufferAttribute).copy(next.attributes.position as BufferAttribute).needsUpdate = true;
      (body.geometry.attributes.normal as BufferAttribute).copy(next.attributes.normal as BufferAttribute).needsUpdate = true;
      next.dispose();
      head.position.copy(curve.getPoint(1));
    },
  };
}

/** One trail of large feet and one of small, leading away. */
function prints(): Thing {
  const root = new Group(), dent = new MeshBasicMaterial({ color: "#4a2a12", transparent: true, depthWrite: false });
  const sand = new Mesh(new CircleGeometry(2.1, 48).rotateX(-Math.PI / 2).scale(1, 1, 0.55), new MeshStandardMaterial({
    transparent: true, roughness: 1, side: DoubleSide, map: paint(256, 256, pen => {
      const g = pen.createRadialGradient(128, 128, 20, 128, 128, 128);
      g.addColorStop(0, "rgb(214 170 104 / 1)");
      g.addColorStop(0.65, "rgb(200 152 90 / 0.9)");
      g.addColorStop(1, "rgb(180 130 70 / 0)");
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
export function pyre(): Group {
  const root = new Group(), log = lacquer("#3a2015");
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
    const stick = mesh(new CylinderGeometry(0.07, 0.07, 1.3, 9), log, row % 2 ? 0 : -0.3 + i * 0.2, 0.08 + row * 0.13, row % 2 ? -0.3 + i * 0.2 : 0);
    if (row % 2) stick.rotation.z = Math.PI / 2;
    else stick.rotation.x = Math.PI / 2;
    root.add(stick);
  }
  return root;
}

export const PROPS: Record<Prop, () => Thing> = { temple, river, ashes, snake, prints, eyes };
