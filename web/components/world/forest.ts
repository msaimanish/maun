import {
  BackSide, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry,
  Quaternion, ShaderChunk, ShaderMaterial, SphereGeometry, Vector2, Vector3, type Material,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { TREE } from "../../lib/staging";
import { deadLeafTexture, leafTexture } from "./paint";
import { dice, limb, taper, v } from "./shape";
import { strips } from "./strips";
import type { Surfaces } from "./surfaces";

// Nothing out here shines, so all of it uses the plainest lighting. It covers most of the screen, and this draws much faster.
const LIFT = new Color(1.18, 1.18, 1.18); // makes up for the sky's reflection, which this lighting leaves out
const UP = v(0, 1, 0);

/** Leaves and grass: they move in the wind, and both sides of each one catch the light. */
function windy(material: MeshLambertMaterial, time: { value: number }, sway: string): MeshLambertMaterial {
  material.onBeforeCompile = shader => {
    shader.uniforms.wind = time;
    shader.vertexShader = "uniform float wind;\n" + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vec3 root = (instanceMatrix * vec4(0.,0.,0.,1.)).xyz; float gust = sin(wind*.9 + root.x*.35 + root.z*.2)*.6 + sin(wind*2.3 + root.x + position.x*2.)*.4; ${sway}`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing", "true"));
  };
  material.customProgramCacheKey = () => sway;
  return material;
}

/** A banyan: a knotted trunk wrapped in its own roots, wide branches, and more roots hanging down from them. */
function banyan(seed: number, height: number, sprays: number, fine: boolean, reach?: Vector3[]) {
  const roll = dice(seed), wood: BufferGeometry[] = [], tips: Vector3[] = [];
  const grow = (base: Vector3, way: Vector3, long: number, thick: number, depth: number) => {
    const bend = v(roll() - 0.5, roll() * 0.5, roll() - 0.5).multiplyScalar(long * 0.45);
    const mid = base.clone().addScaledVector(way, long * 0.5).add(bend), end = base.clone().addScaledVector(way, long).add(v(0, long * 0.08, 0));
    wood.push(limb([base, mid, end], taper(thick, thick * 0.42), { sides: fine ? 14 : depth > 1 ? 9 : 5, rings: fine ? 14 : depth > 1 ? 8 : 4, gnarl: 0.13 }));
    for (let i = 0; i < (fine ? 3 : 1); i++) if (depth < 3 && roll() < 0.75) {
      const from = mid.clone().lerp(end, roll()), drop = Math.min(from.y - 0.05, 1 + roll() * height * 0.55), slip = () => roll() * 0.34 - 0.17;
      wood.push(limb([from, from.clone().add(v(slip(), -drop * 0.35, slip())), from.clone().add(v(slip(), -drop * 0.7, slip())), from.clone().add(v(slip(), -drop, slip()))], taper(0.012 + roll() * 0.022, 0.006), { sides: 4, rings: 7 }));
    }
    if (!depth) return void tips.push(end, mid);
    const forks = 2 + (roll() > 0.45 ? 1 : 0);
    for (let i = 0; i < forks; i++) {
      const next = way.clone().add(v(roll() * 1.7 - 0.85, roll() * 0.55 - 0.1, roll() * 1.7 - 0.85)).normalize();
      grow(end.clone().lerp(mid, 0.12), next, long * (0.62 + roll() * 0.2), thick * 0.42, depth - 1);
    }
  };
  const lean = [roll() * 0.8 - 0.4, roll() * 0.8 - 0.4], thick = height * 0.062, crown = v(lean[0], height * 0.42, lean[1]);
  const flare = (t: number) => thick * (1 + 0.7 * (1 - t) ** 2.2);
  // The top third rounds over, so the branches grow out of a shoulder and not a cut edge.
  const rounded = (t: number) => flare(Math.min(1, t * 1.5)) * Math.sqrt(Math.max(0.0004, 1 - Math.max(0, t * 3 - 2) ** 2));
  wood.push(limb([v(0, -0.3, 0), v(roll() * 0.3, height * 0.2, roll() * 0.3), crown, crown.clone().add(v(0, thick * 1.1, 0))], rounded, { sides: fine ? 40 : 15, rings: fine ? 42 : 18, gnarl: 0.16 }));
  // Roots that came down years ago and grew into the trunk.
  for (let i = 0, count = fine ? 16 : 7; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + roll() * 0.4, turn = roll() * 1.6 - 0.8, wide = 0.05 + roll() * 0.09;
    const on = (t: number, out: number) => {
      const b = a + turn * t, r = flare(t) * out;
      return v(Math.cos(b) * r + crown.x * t, crown.y * t, Math.sin(b) * r + crown.z * t);
    };
    const foot = on(0, 1.6 + roll() * 1.3).setY(-0.1);
    wood.push(limb([on(1, 0.85), on(0.7, 1.02), on(0.35, 1.05), on(0.1, 1.1), foot], t => wide * (0.55 + 0.75 * Math.sin(t * 2.6)) + 0.012, { sides: fine ? 9 : 5, rings: fine ? 18 : 8, gnarl: 0.12 }));
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + roll(), way = v(Math.cos(a), 0, Math.sin(a)), side = v(-way.z, 0, way.x).multiplyScalar(roll() * 1.2 - 0.6);
    const at = (r: number, y: number, s: number) => way.clone().multiplyScalar(thick * r).addScaledVector(side, s).setY(y);
    wood.push(limb([at(0.7, height * 0.13, 0), at(1.7, 0.2, 0.1), at(3.4, 0.03, 0.6), at(5.4, -0.18, 1)], taper(thick * 0.58, 0.03), { sides: fine ? 12 : 6, rings: fine ? 14 : 6, gnarl: 0.16 }));
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + roll() * 0.7;
    grow(crown, v(Math.cos(a), 0.5 + roll() * 0.7, Math.sin(a)).normalize(), height * 0.29, thick * 0.62, 2);
  }
  if (reach) {
    const along = taper(thick * 0.66, 0.07);
    wood.push(limb(reach, t => along(t) * Math.sqrt(Math.min(1, (1 - t) * 6 + 0.004)), { sides: 18, rings: 40, gnarl: 0.14 }));
  }

  // Each square holds a whole spray of leaves. They are lit as one round crown, as real trees are.
  const at: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], middle = v(0, height * 0.55, 0);
  for (let i = 0; i < sprays; i++) {
    const c = tips[i % tips.length].clone().add(v(roll() * 2 - 1, roll() * 1.1 - 0.45, roll() * 2 - 1).multiplyScalar(height * 0.11));
    const q = new Quaternion().setFromAxisAngle(v(roll() - 0.5, roll() - 0.5, roll() - 0.5).normalize(), roll() * 6), s = 0.42 + roll() * 0.34;
    const n = c.clone().sub(middle).normalize().add(v(roll() - 0.5, 0.4, roll() - 0.5).multiplyScalar(0.7)).normalize(), k = at.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = v(x, y, 0).multiplyScalar(s).applyQuaternion(q).add(c);
      at.push(p.x, p.y, p.z);
      normal.push(n.x, n.y, n.z);
      uv.push((x + 1) / 2, (y + 1) / 2);
    }
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const leaf = new BufferGeometry();
  leaf.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  leaf.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  leaf.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  leaf.setIndex(index);
  return { wood: mergeGeometries(wood), leaf };
}

/** The branch he hangs from, in the world. */
export const BRANCH = new Vector3(TREE[0] + 1.6, 3.75, -0.45);

export type Forest = { root: Group; update(time: number): void; /** Less grass and fewer fallen leaves, for slower devices. */ thin(on: boolean): void };

export function forest(surfaces: Surfaces): Forest {
  const g = new Group(), roll = dice(11), time = { value: 0 };
  const bark = new MeshLambertMaterial({ map: surfaces.bark.map, normalMap: surfaces.bark.normalMap, normalScale: new Vector2(1.3, 1.3), color: LIFT });
  const leafy = windy(new MeshLambertMaterial({ map: leafTexture(), color: "#cbd1c5", alphaTest: 0.4, side: DoubleSide }), time, "transformed += vec3(gust*.05, gust*.03, gust*.04);");
  type Placed = { at: Vector3; turn: Quaternion; size: Vector3 };
  /** Many copies of one thing, in strips along the path so that only those in view are drawn. */
  const scatter = (geometry: BufferGeometry, material: Material, count: number, place: (i: number) => Placed, wide = 5, colour?: (i: number) => Color) => {
    const items = Array.from({ length: count }, (_, i) => place(i)), colours = colour && items.map((_, i) => colour(i).clone());
    return strips(items, wide).map(strip => {
      const many = new InstancedMesh(geometry, material, strip.length);
      strip.forEach((from, i) => {
        const { at, turn, size } = items[from];
        many.setMatrixAt(i, new Matrix4().compose(at, turn, size));
        if (colours) many.setColorAt(i, colours[from]);
      });
      many.computeBoundingSphere();
      many.boundingSphere!.radius += 0.3; // the wind moves them a little
      g.add(many);
      return many;
    });
  };
  const shade = (all: InstancedMesh[], casts: boolean) => all.forEach(m => { m.receiveShadow = true; m.castShadow = casts; });
  /** Draws only a part of them. */
  const some = (all: InstancedMesh[], part: number) => all.forEach(m => { m.count = Math.ceil(m.instanceMatrix.count * part); });
  const spin = (a: number) => new Quaternion().setFromAxisAngle(UP, a);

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
  const kinds = [banyan(3, 7.6, 620, false), banyan(17, 9, 700, false), banyan(29, 6.6, 560, false)];
  kinds.forEach(({ wood, leaf }, k) => {
    const mine = spots.filter((_, i) => i % kinds.length === k);
    for (const [geometry, material] of [[wood, bark], [leaf, leafy]] as const) {
      scatter(geometry, material, mine.length, i => {
        const [x, z, s] = mine[i];
        return { at: v(x, 0, z), turn: spin((x * 7 + z * 3) % 6.28), size: v(s, s, s) };
      }, 1);
    }
  });

  // His own tree, with one long branch.
  const [tx, tz] = TREE, own = banyan(41, 8.4, 1500, true, [
    v(-0.1, 2.6, 0), v(0.9, 3.5, 0.5), v(BRANCH.x - tx + 0.1, BRANCH.y + 0.03, BRANCH.z - tz), v(3.9, 4.3, 1.9),
  ]);
  for (const [geometry, material] of [[own.wood, bark], [own.leaf, leafy]] as const) {
    shade(scatter(geometry, material, 1, () => ({ at: v(tx - 0.6, 0, tz), turn: spin(0), size: v(1, 1, 1) })), true);
  }

  const land = new PlaneGeometry(130, 90, 200, 140).rotateX(-Math.PI / 2), at = land.attributes.position, uv = land.attributes.uv;
  const colours = new Float32Array(at.count * 3), c = new Color();
  const height = (x: number, z: number) => {
    const calm = Math.min(1, Math.max(0, (Math.hypot(x, z) - 5) / 5)) * Math.min(1, Math.max(0, (Math.abs(z - 1) - 2) / 4));
    return { calm, y: (Math.sin(x * 0.7) * Math.cos(z * 0.6) + Math.sin(x * 1.9 + z) * 0.4 + Math.cos(z * 2.3 - x) * 0.25) * 0.24 * calm - 0.02 };
  };
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i) + 12, z = at.getZ(i), { calm, y } = height(x, z);
    at.setXYZ(i, x, y, z);
    uv.setXY(i, x / 3.1, z / 3.1);
    // Broad patches of damp and dry, so nobody notices that the texture repeats.
    const damp = 0.5 + 0.5 * Math.sin(x * 0.43 + Math.sin(z * 0.7) * 1.7) * Math.cos(z * 0.39 + Math.sin(x * 0.31));
    c.set("#ffffff").lerp(new Color("#7f9a72"), Math.min(1, calm * 0.75)).multiplyScalar(0.62 + damp * 0.42 + roll() * 0.08);
    colours.set([c.r, c.g, c.b], i * 3);
  }
  land.setAttribute("color", new BufferAttribute(colours, 3));
  land.computeVertexNormals();
  const ground = new Mesh(land, new MeshLambertMaterial({ map: surfaces.soil.map, normalMap: surfaces.soil.normalMap, normalScale: new Vector2(1.2, 1.2), vertexColors: true, color: LIFT }));
  ground.receiveShadow = true;
  g.add(ground);

  /** Somewhere off the path and outside the swept circle. */
  const wild = (keep: number): [number, number] => {
    for (;;) {
      const x = -20 + roll() * 72, z = -13 + roll() * 24;
      if (Math.hypot(x, z) > keep + roll() * 0.8 && !(Math.abs(z - 1) < 0.9 && x > 6)) return [x, z];
    }
  };

  // Grass: thin curved blades, dark at the root and dry at the tip.
  const bladeAt: number[] = [], bladeNormal: number[] = [], bladeColour: number[] = [], bladeIndex: number[] = [];
  const low = new Color("#1d2412"), high = new Color("#8d8a4e"), tint = new Color();
  for (let i = 0; i < 15; i++) {
    const a = roll() * 6.28, h = 0.13 + roll() * 0.3, w = 0.005 + roll() * 0.005, bend = 0.05 + roll() * 0.2, x = Math.cos(a * 3) * 0.08 * roll(), z = Math.sin(a * 3) * 0.08 * roll(), k = bladeAt.length / 3;
    for (let row = 0; row < 3; row++) {
      const t = row / 2, side = w * (1 - t * 0.9), out = bend * t * t;
      for (const s of [-1, 1]) {
        bladeAt.push(x + Math.cos(a) * out - Math.sin(a) * side * s, h * (t - 0.12 * t * t), z + Math.sin(a) * out + Math.cos(a) * side * s);
        bladeNormal.push(Math.cos(a) * 0.45, 0.85, Math.sin(a) * 0.45);
        tint.copy(low).lerp(high, t * (0.55 + 0.45 * ((i * 7) % 5) / 4));
        bladeColour.push(tint.r, tint.g, tint.b);
      }
      if (row) bladeIndex.push(k + row * 2 - 2, k + row * 2 - 1, k + row * 2, k + row * 2 - 1, k + row * 2 + 1, k + row * 2);
    }
  }
  const blades = new BufferGeometry();
  blades.setAttribute("position", new BufferAttribute(new Float32Array(bladeAt), 3));
  blades.setAttribute("normal", new BufferAttribute(new Float32Array(bladeNormal), 3));
  blades.setAttribute("color", new BufferAttribute(new Float32Array(bladeColour), 3));
  blades.setIndex(bladeIndex);
  const grassy = windy(new MeshLambertMaterial({ vertexColors: true, color: LIFT, side: DoubleSide }), time, "transformed.xz += vec2(gust, gust*.5)*position.y*.16;");
  const TUFTS = 5200, LITTER = 2600;
  // Grass grows in patches, not evenly.
  const grass = scatter(blades, grassy, TUFTS, () => {
    let [x, z] = wild(5.3);
    for (let i = 0; i < 5 && Math.sin(x * 1.1 + Math.sin(z * 0.9)) * Math.cos(z * 1.3) < roll() * 0.7 - 0.35; i++) [x, z] = wild(5.3);
    const s = 0.6 + roll() * 0.95;
    return { at: v(x, height(x, z).y - 0.01, z), turn: spin(roll() * 6.28), size: v(s, s * (0.75 + roll() * 0.5), s) };
  });
  shade(grass, false);

  const curled = new PlaneGeometry(0.1, 0.15, 2, 2).rotateX(-Math.PI / 2), curl = curled.attributes.position;
  for (let i = 0; i < curl.count; i++) curl.setY(i, Math.abs(curl.getX(i)) * 0.45 + curl.getZ(i) ** 2 * 1.6);
  curled.computeVertexNormals();
  const litter = scatter(curled, new MeshLambertMaterial({ map: deadLeafTexture(), alphaTest: 0.4, side: DoubleSide }), LITTER, () => {
    const [x, z] = wild(4.9), s = 0.6 + roll() * 0.8;
    return { at: v(x, height(x, z).y + 0.012, z), turn: spin(roll() * 6.28).multiply(new Quaternion().setFromAxisAngle(v(1, 0, 0), roll() * 0.7 - 0.35)), size: v(s, s, s) };
  }, 5, () => c.setHSL(0.06 + roll() * 0.05, 0.35 + roll() * 0.3, 0.42 + roll() * 0.32));
  shade(litter, false);

  const rock = new IcosahedronGeometry(1, 3), rockAt = rock.attributes.position;
  for (let i = 0; i < rockAt.count; i++) {
    const p = v(rockAt.getX(i), rockAt.getY(i), rockAt.getZ(i)), r = 1 + 0.17 * Math.sin(p.x * 3.1 + p.y * 2) + 0.12 * Math.sin(p.z * 5.3 + p.x * 2) + 0.05 * Math.sin(p.y * 11);
    rockAt.setXYZ(i, p.x * r, p.y * r * 0.62, p.z * r);
  }
  rock.computeVertexNormals();
  const rocks = scatter(rock, new MeshLambertMaterial({ map: surfaces.stone.map, normalMap: surfaces.stone.normalMap, color: "#8d8880" }), 240, i => {
    const [x, z] = wild(5.6), s = i % 9 ? 0.03 + roll() * 0.08 : 0.15 + roll() * 0.24;
    return { at: v(x, height(x, z).y + s * 0.12, z), turn: spin(roll() * 6.28), size: v(s, s, s * (0.7 + roll() * 0.5)) };
  });
  shade(rocks, true);

  return {
    root: g,
    update(now) { time.value = now; },
    thin(on) {
      some(grass, on ? 1 / 2 : 1);
      some(litter, on ? 1 / 3 : 1);
    },
  };
}

/** Night with a low moon, which turns into morning if the player wins. */
export function sky(): Mesh<SphereGeometry, ShaderMaterial> {
  return new Mesh(new SphereGeometry(90, 40, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    uniforms: { dawn: { value: 0 }, time: { value: 0 }, moon: { value: new Vector3(0.16, 0.2, -1).normalize() }, rim: { value: 0.996 }, flash: { value: 0 }, rich: { value: 0 }, star: { value: -1 } },
    vertexShader: `varying vec3 vWay; void main(){ vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform float dawn, time, rim, flash, rich, star; uniform vec3 moon; varying vec3 vWay;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); float a=hash(vec3(i,1.)), b=hash(vec3(i+vec2(1,0),1.)), c=hash(vec3(i+vec2(0,1),1.)), d=hash(vec3(i+vec2(1,1),1.)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      void main(){
        vec3 d = normalize(vWay); float h = clamp(d.y, 0., 1.);
        vec3 night = mix(vec3(.022,.062,.085), vec3(.004,.008,.024), pow(h,.45));
        vec3 day = mix(vec3(1.5,.52,.16), vec3(.16,.2,.42), pow(h,.42));
        // Indigo above and wine red where it meets the trees, like dyed cloth.
        night = mix(night, mix(mix(vec3(.118,.032,.058), vec3(.032,.032,.105), smoothstep(0.,.3,h)), vec3(.008,.008,.04), smoothstep(.22,.9,h)), rich);
        vec3 cell = floor(d*170.); float s = hash(cell);
        float twinkle = step(.9978, s) * (1.-smoothstep(.12,.5,length(fract(d*170.)-.5))) * (.5+.5*sin(time*2.+s*900.));
        night += twinkle * vec3(.75,.85,1.) * smoothstep(.04,.3,h);
        float m = dot(d, moon), small = .004/(1.-rim), disc = smoothstep(rim-.0002,rim+.0002,m);
        vec2 face = (d.xy-moon.xy)*30.*sqrt(small)+7.; float seas = noise(face)*.5 + noise(face*2.3)*.26 + noise(face*6.1)*.15 + noise(face*14.)*.09; seas += (noise(face*31.)-.5)*.1*(1.-min(1.,small));
        float edge = clamp((1.-m)/(1.-rim+.0001), 0., 1.); // it darkens towards its rim, because it's a ball
        vec3 lune = mix(vec3(1.02,.98,.9), vec3(.86,.86,.84), min(1.,small))*mix(vec3(1.), vec3(.8,.72,.8), rich*rich) * (1.-.62*smoothstep(.4,.66,seas)) * (.45+.55*sqrt(1.-edge*.96));
        night += vec3(.12,.15,.14)*pow(max(m,0.),50.*small) + vec3(.13,.15,.19)*pow(max(m,0.),420.*small);
        night = mix(night, lune, disc);
        vec2 drift = d.xy*vec2(5.,17.)+vec2(time*.012,0.);
        float puff = noise(drift)*.5 + noise(drift*2.1+4.)*.27 + noise(drift*4.3+9.)*.15 + noise(drift*9.1)*.08;
        float cloud = smoothstep(.46,.74, puff) * smoothstep(.36,.08,abs(d.y-.17));
        night = mix(night, night*.3 + vec3(.012,.026,.032) + vec3(.24,.26,.32)*pow(max(m,0.),90.)*(1.-cloud*.6), cloud*mix(.8,.8*small,disc));
        // A shooting star, through the open sky beside the word: a bright head with a tail that thins out behind it.
        if (star >= 0.) { vec2 run = normalize(vec2(-.75,-.66)), off = d.xy - vec2(-.043,.344) - run*star*.24; float along = dot(off, -run), side = abs(dot(off, vec2(-run.y, run.x)));
          night += vec3(1.9,1.7,1.3) * smoothstep(max(.0003,.0022*(1.-along/.12)),0.,side) * smoothstep(-.004,.0,along) * pow(max(0., 1.-along/.12), 2.) * smoothstep(0.,.12,star) * smoothstep(1.,.85,star) * step(0.,-d.z); }
        // Far trees along the horizon, so the forest never seems to end.
        float way = atan(d.x, d.z), tops = .012 + .036*noise(vec2(way*9.,2.)) + .026*noise(vec2(way*31.,5.)) + .012*noise(vec2(way*110.,8.));
        float wood = smoothstep(tops+.006, tops-.006, d.y); night = mix(night, mix(vec3(.006,.017,.022), vec3(.012,.008,.024), rich) + mix(vec3(.012,.026,.03), vec3(.04,.014,.032), rich)*smoothstep(.09,-.02,d.y), wood);
        vec3 sun = day + vec3(3.2,1.7,.6)*pow(max(dot(d, normalize(vec3(0.,.09,-1.))),0.),260.) + vec3(.7,.25,.05)*pow(max(dot(d, normalize(vec3(0.,.05,-1.))),0.),9.);
        sun += vec3(.5,.18,.12)*cloud*.6; sun = mix(sun, vec3(.3,.12,.07), wood*.8);
        night += flash*vec3(.3,.42,.6)*(.25+.75*puff)*(1.-wood)*exp(-pow((way-2.85)*1.6, 2.)); // far lightning, inside the clouds
        gl_FragColor = vec4(mix(night, sun, dawn), 1.); }`,
  }));
}
