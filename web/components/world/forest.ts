import {
  BackSide, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { TREE } from "../../lib/staging";

/** The same forest every time. */
export function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A tube that gets thinner along its length. */
function limb(path: Vector3[], from: number, to: number, sides = 7, rings = 9): BufferGeometry {
  const curve = new CatmullRomCurve3(path), frames = curve.computeFrenetFrames(rings), at: number[] = [], normal: number[] = [], index: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, p = curve.getPoint(t), r = from + (to - from) * t ** 0.8;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2, bump = 1 + 0.16 * Math.sin(a * 3 + i * 1.3);
      const n = frames.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a));
      at.push(p.x + n.x * r * bump, p.y + n.y * r * bump, p.z + n.z * r * bump);
      normal.push(n.x, n.y, n.z);
      if (i < rings && s < sides) {
        const k = i * (sides + 1) + s;
        index.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  g.setIndex(index);
  return g;
}

/** A banyan: a thick twisted trunk, wide branches, and roots hanging down from them. */
function banyan(seed: number, height: number, leaves: number, reach?: Vector3[]) {
  const roll = dice(seed), wood: BufferGeometry[] = [], tips: Vector3[] = [];
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const grow = (base: Vector3, way: Vector3, long: number, thick: number, depth: number) => {
    const bend = v(roll() - 0.5, roll() * 0.5, roll() - 0.5).multiplyScalar(long * 0.45);
    const mid = base.clone().addScaledVector(way, long * 0.5).add(bend), end = base.clone().addScaledVector(way, long).add(v(0, long * 0.08, 0));
    wood.push(limb([base, mid, end], thick, thick * 0.42, depth > 1 ? 8 : 5, depth > 1 ? 9 : 5));
    if (depth < 3 && roll() < 0.75) {
      const from = mid.clone().lerp(end, roll()), drop = Math.min(from.y - 0.05, 1 + roll() * height * 0.55);
      wood.push(limb([from, from.clone().add(v(roll() * 0.3 - 0.15, -drop * 0.5, roll() * 0.3 - 0.15)), from.clone().add(v(roll() * 0.3 - 0.15, -drop, 0))], 0.035, 0.01, 4, 5));
    }
    if (!depth) return void tips.push(end, mid);
    const forks = 2 + (roll() > 0.45 ? 1 : 0);
    for (let i = 0; i < forks; i++) {
      const next = way.clone().add(v(roll() * 1.7 - 0.85, roll() * 0.55 - 0.1, roll() * 1.7 - 0.85)).normalize();
      grow(end, next, long * (0.62 + roll() * 0.2), thick * 0.42, depth - 1);
    }
  };
  const crown = v(roll() * 0.8 - 0.4, height * 0.42, roll() * 0.8 - 0.4), thick = height * 0.062;
  wood.push(limb([v(0, -0.3, 0), v(roll() * 0.3, height * 0.2, roll() * 0.3), crown], thick * 1.7, thick, 11, 12));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + roll();
    wood.push(limb([v(Math.cos(a) * thick * 0.6, height * 0.12, Math.sin(a) * thick * 0.6), v(Math.cos(a) * thick * 1.9, 0.12, Math.sin(a) * thick * 1.9), v(Math.cos(a) * thick * 4, -0.15, Math.sin(a) * thick * 4)], thick * 0.6, 0.03, 6, 6));
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + roll() * 0.7;
    grow(crown, v(Math.cos(a), 0.5 + roll() * 0.7, Math.sin(a)).normalize(), height * 0.29, thick * 0.62, 2);
  }
  if (reach) wood.push(limb(reach, thick * 0.72, 0.07, 9, 14));

  const at: number[] = [], normal: number[] = [], per = Math.ceil(leaves / tips.length);
  for (const tip of tips) for (let i = 0; i < per; i++) {
    const c = tip.clone().add(v(roll() * 2 - 1, roll() * 1.1 - 0.45, roll() * 2 - 1).multiplyScalar(height * 0.12));
    const q = new Quaternion().setFromAxisAngle(v(roll() - 0.5, roll() - 0.5, roll() - 0.5).normalize(), roll() * 6), s = 0.13 + roll() * 0.16;
    const corner = (x: number, y: number) => v(x, y, 0).multiplyScalar(s).applyQuaternion(q).add(c);
    const [a, b, d, e] = [corner(0, -1), corner(0.55, 0), corner(0, 1.1), corner(-0.55, 0)], n = v(0, 0, 1).applyQuaternion(q);
    for (const p of [a, b, d, a, d, e]) {
      at.push(p.x, p.y, p.z);
      normal.push(n.x, Math.abs(n.y) + 0.3, n.z);
    }
  }
  const leaf = new BufferGeometry();
  leaf.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  leaf.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  return { wood: mergeGeometries(wood), leaf };
}

/** The branch he hangs from, in the world. */
export const BRANCH = new Vector3(TREE[0] + 1.6, 3.75, -0.45);

export function forest(): Group {
  const g = new Group(), roll = dice(11);
  const bark = new MeshStandardMaterial({ color: "#4a3a34", roughness: 0.95 });
  const leafy = new MeshStandardMaterial({ color: "#27493c", roughness: 0.75, side: DoubleSide });

  // Trees stand behind the action, and in a far row behind the camera for the shots that look back.
  const spots: [number, number, number][] = [];
  for (let tries = 0; spots.length < 46 && tries < 4000; tries++) {
    const back = roll() < 0.84, x = -30 + roll() * 84, z = back ? -5.5 - roll() ** 1.3 * 26 : 23 + roll() * 9;
    if (Math.hypot(x, z) < 8.2 || Math.hypot(x - TREE[0], z - TREE[1]) < 5.5) continue;
    if (Math.abs(x) < 3.4 && z < 0 && z > -13) continue; // keep the moon in view
    if (z < 0 && Math.abs(x - 39.6 + z * 0.02) < 4.2) continue;
    if (spots.some(([a, b]) => Math.hypot(a - x, b - z) < 4)) continue;
    spots.push([x, z, 0.75 + roll() * 0.7]);
  }
  for (const [x, z] of [[-7.6, 5.4], [8.4, 4.4], [15, 14], [22.5, 15], [30, 14.5]]) spots.push([x, z, 0.8]);
  const kinds = [banyan(3, 7.6, 900), banyan(17, 9, 1000), banyan(29, 6.6, 800)];
  kinds.forEach(({ wood, leaf }, k) => {
    const mine = spots.filter((_, i) => i % kinds.length === k);
    for (const [geometry, material] of [[wood, bark], [leaf, leafy]] as const) {
      const trees = new InstancedMesh(geometry, material, mine.length);
      mine.forEach(([x, z, s], i) => trees.setMatrixAt(i, new Matrix4().compose(new Vector3(x, 0, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (x * 7 + z * 3) % 6.28), new Vector3(s, s, s))));
      trees.receiveShadow = false; // they are too far away for anyone to notice
      trees.frustumCulled = false;
      g.add(trees);
    }
  });

  // His own tree, with one long branch.
  const [tx, tz] = TREE, own = banyan(41, 8.4, 2200, [
    new Vector3(-0.1, 2.6, 0), new Vector3(0.9, 3.5, 0.5), new Vector3(BRANCH.x - tx + 0.1, BRANCH.y + 0.03, BRANCH.z - tz), new Vector3(3.9, 4.3, 1.9),
  ]);
  for (const m of [new Mesh(own.wood, bark), new Mesh(own.leaf, leafy)]) {
    m.position.set(tx - 0.6, 0, tz);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }

  const land = new PlaneGeometry(130, 90, 200, 140).rotateX(-Math.PI / 2), at = land.attributes.position;
  const colours = new Float32Array(at.count * 3), c = new Color();
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i) + 12, z = at.getZ(i);
    const calm = Math.min(1, Math.max(0, (Math.hypot(x, z) - 5) / 5)) * Math.min(1, Math.max(0, (Math.abs(z - 1) - 2) / 4));
    const bumps = Math.sin(x * 0.7) * Math.cos(z * 0.6) + Math.sin(x * 1.9 + z) * 0.4 + Math.cos(z * 2.3 - x) * 0.25;
    at.setXYZ(i, x, bumps * 0.24 * calm - 0.02, z);
    c.set("#3b2c22").lerp(new Color("#1f2a22"), Math.min(1, calm * 0.8 + roll() * 0.25)).multiplyScalar(0.82 + roll() * 0.36);
    colours.set([c.r, c.g, c.b], i * 3);
  }
  land.setAttribute("color", new BufferAttribute(colours, 3));
  land.computeVertexNormals();
  const ground = new Mesh(land, new MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  g.add(ground);

  // Tufts of dry grass.
  const blades: BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = roll() * 6.28, h = 0.16 + roll() * 0.24, w = 0.014, lean = 0.12;
    const blade = new BufferGeometry(), x = Math.cos(a) * 0.05, z = Math.sin(a) * 0.05;
    blade.setAttribute("position", new BufferAttribute(new Float32Array([x - w, 0, z, x + w, 0, z, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean]), 3));
    blade.setAttribute("normal", new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    blades.push(blade);
  }
  const grass = new InstancedMesh(mergeGeometries(blades), new MeshStandardMaterial({ color: "#5d6a3a", roughness: 1, side: DoubleSide }), 3400);
  for (let i = 0; i < 3400; ) {
    const x = -20 + roll() * 72, z = -13 + roll() * 24;
    if (Math.hypot(x, z) < 5.3 + roll() || (Math.abs(z - 1) < 0.9 && x > 6)) continue;
    const s = 0.7 + roll() * 1.3;
    grass.setMatrixAt(i++, new Matrix4().compose(new Vector3(x, -0.02, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), roll() * 6), new Vector3(s, s, s)));
  }
  grass.receiveShadow = true;
  grass.frustumCulled = false;
  g.add(grass);
  return g;
}

/** Night with a low moon, which turns into morning if the player wins. */
export function sky(): Mesh<SphereGeometry, ShaderMaterial> {
  return new Mesh(new SphereGeometry(90, 40, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    uniforms: { dawn: { value: 0 }, time: { value: 0 }, moon: { value: new Vector3(0.16, 0.2, -1).normalize() } },
    vertexShader: `varying vec3 vWay; void main(){ vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform float dawn, time; uniform vec3 moon; varying vec3 vWay;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); float a=hash(vec3(i,1.)), b=hash(vec3(i+vec2(1,0),1.)), c=hash(vec3(i+vec2(0,1),1.)), d=hash(vec3(i+vec2(1,1),1.)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      void main(){
        vec3 d = normalize(vWay); float h = clamp(d.y, 0., 1.);
        vec3 night = mix(vec3(.022,.062,.085), vec3(.004,.008,.024), pow(h,.45));
        vec3 day = mix(vec3(1.5,.52,.16), vec3(.16,.2,.42), pow(h,.42));
        vec3 cell = floor(d*170.); float s = hash(cell);
        float star = step(.9978, s) * (1.-smoothstep(.12,.5,length(fract(d*170.)-.5))) * (.5+.5*sin(time*2.+s*900.));
        night += star * vec3(.75,.85,1.) * smoothstep(.04,.3,h);
        float m = dot(d, moon), disc = smoothstep(.9958,.9962,m);
        vec2 face = (d.xy-moon.xy)*30.+7.; float seas = noise(face)*.6 + noise(face*2.3)*.4;
        vec3 lune = vec3(.92,.62,.3) * (1.-.5*smoothstep(.45,.75,seas));
        night += vec3(.12,.15,.14)*pow(max(m,0.),50.) + vec3(.2,.14,.07)*pow(max(m,0.),420.);
        night = mix(night, lune, disc);
        float cloud = smoothstep(.5,.82, noise(d.xy*vec2(5.,17.)+vec2(time*.012,0.))) * smoothstep(.34,.1,abs(d.y-.17));
        night = mix(night, night*.35 + vec3(.012,.026,.032), cloud*.75);
        vec3 sun = day + vec3(3.2,1.7,.6)*pow(max(dot(d, normalize(vec3(0.,.09,-1.))),0.),260.) + vec3(.7,.25,.05)*pow(max(dot(d, normalize(vec3(0.,.05,-1.))),0.),9.);
        sun += vec3(.5,.18,.12)*cloud*.6;
        gl_FragColor = vec4(mix(night, sun, dawn), 1.); }`,
  }));
}
